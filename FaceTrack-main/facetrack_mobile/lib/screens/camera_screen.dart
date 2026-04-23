import 'dart:async';
import 'dart:convert';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';
import 'package:fluttertoast/fluttertoast.dart';
import 'package:image/image.dart' as img;

import '../models/models.dart';
import '../services/api_service.dart';
import '../services/auth_storage.dart';
import '../services/camera_websocket.dart';

const int _frameIntervalMs = 350;
const double _minConfidence = 80.0;
const int _noSessionRecheckMs = 60000;

class _FaceState {
  final FaceResult face;
  bool marked;
  bool noSession;
  bool marking;

  _FaceState({
    required this.face,
    this.marked = false,
    this.noSession = false,
    this.marking = false,
  });
}

class CameraScreen extends StatefulWidget {
  final VoidCallback onLogout;
  const CameraScreen({super.key, required this.onLogout});

  @override
  State<CameraScreen> createState() => _CameraScreenState();
}

class _CameraScreenState extends State<CameraScreen>
    with WidgetsBindingObserver {
  CameraController? _cameraController;
  bool _cameraError = false;
  String _cameraErrorMsg = '';
  bool _cameraStarting = true;

  CameraWebSocket? _ws;
  WsStatus _wsStatus = WsStatus.connecting;

  Timer? _frameTimer;
  bool _sendingFrame = false;

  List<_FaceState> _faces = [];
  final Set<int> _markingIds = {};
  final Set<int> _markedIds = {};

  // Debug counters
  int _framesSent = 0;
  int _framesReceived = 0;
  int _lastTotalDetected = 0;

  String? _token;

  Size _previewSize = Size.zero;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _init();
  }

  Future<void> _init() async {
    _token = await AuthStorage.getToken();
    if (_token == null) {
      widget.onLogout();
      return;
    }
    await _startCamera();
    _connectWs();
  }

  Future<void> _startCamera() async {
    setState(() {
      _cameraStarting = true;
      _cameraError = false;
    });
    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) throw Exception('No camera found on device');

      // Prefer rear camera, fallback to front
      CameraDescription camera = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.back,
        orElse: () => cameras.first,
      );

      final ctrl = CameraController(
        camera,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.jpeg,
      );
      await ctrl.initialize();
      if (!mounted) return;
      _cameraController = ctrl;
      setState(() => _cameraStarting = false);
      _startFrameTimer();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _cameraStarting = false;
        _cameraError = true;
        _cameraErrorMsg = e.toString();
      });
    }
  }

  void _connectWs() {
    _ws?.dispose();
    _ws = CameraWebSocket(
      token: _token!,
      onFrame: _handleFrame,
      onStatus: (s) {
        if (mounted) setState(() => _wsStatus = s);
        if (s == WsStatus.closed) {
          // auto-reconnect is handled inside CameraWebSocket
        }
      },
    );
    _ws!.connect();
  }

  void _startFrameTimer() {
    _frameTimer?.cancel();
    _frameTimer = Timer.periodic(
      Duration(milliseconds: _frameIntervalMs),
      (_) => _captureAndSend(),
    );
  }

  Future<void> _captureAndSend() async {
    if (_sendingFrame) return;
    if (_cameraController == null || !_cameraController!.value.isInitialized) {
      return;
    }
    if (_wsStatus != WsStatus.open) return;
    _sendingFrame = true;
    try {
      final xFile = await _cameraController!.takePicture();
      final bytes = await xFile.readAsBytes();

      // Resize to max 640px wide so backend processes faster (same as web app)
      final decoded = await compute(_resizeImage, bytes);
      final b64 = base64Encode(decoded);
      _ws?.sendFrame(b64);
      if (mounted) setState(() => _framesSent++);
    } catch (_) {
      // Ignore capture errors
    } finally {
      _sendingFrame = false;
    }
  }

  static Uint8List _resizeImage(Uint8List bytes) {
    final original = img.decodeImage(bytes);
    if (original == null) return bytes;
    // Fix rotation from EXIF
    final fixed = img.bakeOrientation(original);
    // Resize to 640 wide max
    final resized =
        fixed.width > 640 ? img.copyResize(fixed, width: 640) : fixed;
    return Uint8List.fromList(img.encodeJpg(resized, quality: 75));
  }

  void _handleFrame(WsFrame frame) {
    if (!mounted) return;

    setState(() {
      _framesReceived++;
      _lastTotalDetected = frame.count;
      // Build a new faces list preserving mark state for known faces
      final Map<int, _FaceState> existing = {
        for (final f in _faces) f.face.dbId: f,
      };
      _faces =
          frame.faces.map((face) {
            if (existing.containsKey(face.dbId)) {
              final prev = existing[face.dbId]!;
              return _FaceState(
                face: face,
                marked: prev.marked,
                noSession: prev.noSession,
                marking: prev.marking,
              );
            }
            return _FaceState(face: face);
          }).toList();
    });

    // Auto-mark high confidence faces
    for (final fs in _faces) {
      if (fs.face.confidence >= _minConfidence &&
          !fs.marked &&
          !fs.noSession &&
          !_markingIds.contains(fs.face.dbId) &&
          !_markedIds.contains(fs.face.dbId)) {
        _markFace(fs.face);
      }
    }
  }

  Future<void> _markFace(FaceResult face) async {
    if (_markingIds.contains(face.dbId) || _markedIds.contains(face.dbId)) {
      return;
    }
    _markingIds.add(face.dbId);
    _updateFaceMarking(face.dbId, marking: true);

    try {
      final resp = await ApiService.markDirect([face], _token!);
      if (!mounted) return;

      for (final result in resp.recognized) {
        if (result.studentId == face.studentId) {
          if (result.noActiveSession) {
            _updateFaceNoSession(face.dbId);
            Fluttertoast.showToast(
              msg: 'No active session for ${face.name}',
              backgroundColor: const Color(0xFF92400E),
              textColor: Colors.white,
            );
            // recheck after 60s
            Future.delayed(Duration(milliseconds: _noSessionRecheckMs), () {
              _markedIds.remove(face.dbId);
              if (mounted) {
                _updateFaceNoSessionClear(face.dbId);
              }
            });
          } else if (result.alreadyMarked) {
            _markedIds.add(face.dbId);
            _updateFaceMarked(face.dbId);
            Fluttertoast.showToast(
              msg: '${face.name} already marked',
              backgroundColor: const Color(0xFF065F46),
              textColor: Colors.white,
            );
          } else {
            _markedIds.add(face.dbId);
            _updateFaceMarked(face.dbId);
            final label = [
              result.className,
              result.sessionName,
            ].where((s) => s != null && s.isNotEmpty).join(' · ');
            Fluttertoast.showToast(
              msg: '${face.name}${label.isNotEmpty ? ' - $label' : ''}',
              backgroundColor: const Color(0xFF065F46),
              textColor: Colors.white,
            );
          }
        }
      }
    } catch (e) {
      if (!mounted) return;
      final msg = e.toString().replaceFirst('Exception: ', '');
      if (msg.contains('Unauthorized')) {
        await AuthStorage.clearToken();
        widget.onLogout();
        return;
      }
      Fluttertoast.showToast(
        msg: 'Error: $msg',
        backgroundColor: const Color(0xFF7F1D1D),
        textColor: Colors.white,
      );
      _updateFaceMarking(face.dbId, marking: false);
    } finally {
      _markingIds.remove(face.dbId);
    }
  }

  void _markAll() {
    final eligible =
        _faces
            .where(
              (fs) =>
                  !fs.marked &&
                  !fs.noSession &&
                  !_markingIds.contains(fs.face.dbId),
            )
            .toList();
    for (final fs in eligible) {
      _markFace(fs.face);
    }
  }

  void _updateFaceMarking(int dbId, {required bool marking}) {
    if (!mounted) return;
    setState(() {
      for (final fs in _faces) {
        if (fs.face.dbId == dbId) fs.marking = marking;
      }
    });
  }

  void _updateFaceMarked(int dbId) {
    if (!mounted) return;
    setState(() {
      for (final fs in _faces) {
        if (fs.face.dbId == dbId) {
          fs.marked = true;
          fs.marking = false;
        }
      }
    });
  }

  void _updateFaceNoSession(int dbId) {
    if (!mounted) return;
    setState(() {
      for (final fs in _faces) {
        if (fs.face.dbId == dbId) {
          fs.noSession = true;
          fs.marking = false;
        }
      }
    });
  }

  void _updateFaceNoSessionClear(int dbId) {
    setState(() {
      for (final fs in _faces) {
        if (fs.face.dbId == dbId) {
          fs.noSession = false;
        }
      }
    });
  }

  Future<void> _logout() async {
    _frameTimer?.cancel();
    _ws?.dispose();
    await _cameraController?.dispose();
    await AuthStorage.clearToken();
    widget.onLogout();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _frameTimer?.cancel();
    _ws?.dispose();
    _cameraController?.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (_cameraController == null) return;
    if (state == AppLifecycleState.inactive) {
      _frameTimer?.cancel();
      _cameraController?.dispose();
      _cameraController = null;
    } else if (state == AppLifecycleState.resumed) {
      _startCamera();
    }
  }

  // ── UI ────────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final int detected = _faces.length;
    final int marked = _faces.where((f) => f.marked).length;
    final int noSession = _faces.where((f) => f.noSession).length;
    final int eligible =
        _faces.where((f) => !f.marked && !f.noSession && !f.marking).length;

    return Scaffold(
      backgroundColor: const Color(0xFF030712),
      body: SafeArea(
        child: Column(
          children: [
            _buildHeader(),
            _buildStatsBar(detected, marked, noSession),
            // Camera preview
            Expanded(
              child: Stack(
                children: [
                  _buildCameraPreview(),
                  if (_faces.isNotEmpty) _buildFaceOverlay(),
                ],
              ),
            ),
            _buildFaceList(eligible),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader() {
    Color wsColor;
    switch (_wsStatus) {
      case WsStatus.open:
        wsColor = const Color(0xFF34D399);
        break;
      case WsStatus.connecting:
        wsColor = const Color(0xFFFBBF24);
        break;
      case WsStatus.closed:
        wsColor = const Color(0xFFF87171);
        break;
    }

    return Container(
      color: const Color(0xFF111827),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          const Icon(
            Icons.face_retouching_natural,
            color: Color(0xFF818CF8),
            size: 22,
          ),
          const SizedBox(width: 8),
          const Text(
            'FaceTrack',
            style: TextStyle(
              color: Colors.white,
              fontSize: 18,
              fontWeight: FontWeight.bold,
            ),
          ),
          const Spacer(),
          // WS status dot
          Container(
            width: 10,
            height: 10,
            decoration: BoxDecoration(color: wsColor, shape: BoxShape.circle),
          ),
          const SizedBox(width: 12),
          IconButton(
            icon: const Icon(Icons.logout, color: Color(0xFF9CA3AF), size: 20),
            onPressed: _logout,
            tooltip: 'Logout',
          ),
        ],
      ),
    );
  }

  Widget _buildStatsBar(int detected, int marked, int noSession) {
    return Container(
      color: const Color(0xFF1F2937),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _statChip('$detected', 'Detected', const Color(0xFF818CF8)),
              _statChip('$marked', 'Marked', const Color(0xFF34D399)),
              _statChip('$noSession', 'No Session', const Color(0xFFFBBF24)),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Sent: $_framesSent  Recv: $_framesReceived  Raw: $_lastTotalDetected',
            style: const TextStyle(color: Color(0xFF4B5563), fontSize: 10),
          ),
        ],
      ),
    );
  }

  Widget _statChip(String value, String label, Color color) {
    return Column(
      children: [
        Text(
          value,
          style: TextStyle(
            color: color,
            fontSize: 18,
            fontWeight: FontWeight.bold,
          ),
        ),
        Text(
          label,
          style: const TextStyle(color: Color(0xFF9CA3AF), fontSize: 11),
        ),
      ],
    );
  }

  Widget _buildCameraPreview() {
    if (_cameraStarting) {
      return const Center(
        child: CircularProgressIndicator(color: Color(0xFF818CF8)),
      );
    }
    if (_cameraError) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.no_photography,
              color: Color(0xFF6B7280),
              size: 56,
            ),
            const SizedBox(height: 12),
            Text(
              _cameraErrorMsg,
              style: const TextStyle(color: Color(0xFF6B7280)),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: _startCamera,
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF4F46E5),
              ),
              child: const Text('Retry', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      );
    }
    if (_cameraController == null || !_cameraController!.value.isInitialized) {
      return const SizedBox.shrink();
    }
    return LayoutBuilder(
      builder: (context, constraints) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) {
            setState(() {
              _previewSize = constraints.biggest;
            });
          }
        });
        return ClipRect(
          child: SizedBox.expand(
            child: FittedBox(
              fit: BoxFit.cover,
              child: SizedBox(
                width: _cameraController!.value.previewSize!.height,
                height: _cameraController!.value.previewSize!.width,
                child: CameraPreview(_cameraController!),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildFaceOverlay() {
    if (_previewSize == Size.zero) return const SizedBox.shrink();
    return Positioned.fill(
      child: CustomPaint(
        painter: _FaceOverlayPainter(faces: _faces, previewSize: _previewSize),
      ),
    );
  }

  Widget _buildFaceList(int eligible) {
    if (_faces.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Text(
          'No faces detected',
          style: TextStyle(color: Color(0xFF6B7280)),
        ),
      );
    }

    return Container(
      constraints: const BoxConstraints(maxHeight: 240),
      color: const Color(0xFF111827),
      child: Column(
        children: [
          if (eligible > 1)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
              child: SizedBox(
                width: double.infinity,
                height: 40,
                child: ElevatedButton.icon(
                  onPressed: _markAll,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF4F46E5),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                  icon: const Icon(
                    Icons.done_all,
                    size: 18,
                    color: Colors.white,
                  ),
                  label: Text(
                    'Mark All ($eligible)',
                    style: const TextStyle(color: Colors.white),
                  ),
                ),
              ),
            ),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(vertical: 4),
              itemCount: _faces.length,
              itemBuilder: (_, i) => _buildFaceCard(_faces[i]),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFaceCard(_FaceState fs) {
    Color borderColor;
    Color badgeColor;

    if (fs.marked) {
      borderColor = const Color(0xFF34D399);
    } else if (fs.noSession) {
      borderColor = const Color(0xFFFBBF24);
    } else {
      borderColor = const Color(0xFF818CF8);
    }

    final conf = fs.face.confidence;
    if (conf >= 80) {
      badgeColor = const Color(0xFF34D399);
    } else if (conf >= 70) {
      badgeColor = const Color(0xFFFBBF24);
    } else {
      badgeColor = const Color(0xFFF87171);
    }

    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFF1F2937),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: borderColor.withAlpha(100)),
      ),
      child: Row(
        children: [
          // Avatar
          CircleAvatar(
            radius: 20,
            backgroundColor: const Color(0xFF374151),
            child: Text(
              fs.face.name.isNotEmpty ? fs.face.name[0].toUpperCase() : '?',
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const SizedBox(width: 10),
          // Info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  fs.face.name,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                if (fs.face.className != null)
                  Text(
                    fs.face.className!,
                    style: const TextStyle(
                      color: Color(0xFF9CA3AF),
                      fontSize: 12,
                    ),
                  ),
              ],
            ),
          ),
          // Confidence badge
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(
              color: badgeColor.withAlpha(40),
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: badgeColor.withAlpha(120)),
            ),
            child: Text(
              '${conf.toStringAsFixed(0)}%',
              style: TextStyle(
                color: badgeColor,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          const SizedBox(width: 8),
          // Action
          if (fs.marked)
            const Icon(Icons.check_circle, color: Color(0xFF34D399), size: 22)
          else if (fs.noSession)
            const Icon(
              Icons.warning_amber_rounded,
              color: Color(0xFFFBBF24),
              size: 22,
            )
          else if (fs.marking)
            const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: Color(0xFF818CF8),
              ),
            )
          else
            GestureDetector(
              onTap: () => _markFace(fs.face),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: const Color(0xFF4F46E5),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: const Text(
                  'Mark',
                  style: TextStyle(color: Colors.white, fontSize: 13),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// ── Face Bounding Box Overlay ─────────────────────────────────────────────────

class _FaceOverlayPainter extends CustomPainter {
  final List<_FaceState> faces;
  final Size previewSize;

  _FaceOverlayPainter({required this.faces, required this.previewSize});

  @override
  void paint(Canvas canvas, Size size) {
    for (final fs in faces) {
      final loc = fs.face.location;
      if (loc == null) continue;

      Color color;
      if (fs.marked) {
        color = const Color(0xFF34D399);
      } else if (fs.noSession) {
        color = const Color(0xFFFBBF24);
      } else {
        color = const Color(0xFF818CF8);
      }

      final paint =
          Paint()
            ..color = color
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.5;

      // Scale bounding box from model coordinates to display coordinates
      // The model typically works on e.g. 640x480; we scale to actual display
      final scaleX = size.width / previewSize.width;
      final scaleY = size.height / previewSize.height;

      final rect = Rect.fromLTRB(
        loc.left * scaleX,
        loc.top * scaleY,
        loc.right * scaleX,
        loc.bottom * scaleY,
      );

      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, const Radius.circular(4)),
        paint,
      );

      // Name label
      final tp = TextPainter(
        text: TextSpan(
          text: ' ${fs.face.name} ',
          style: TextStyle(
            color: Colors.white,
            fontSize: 11,
            fontWeight: FontWeight.w600,
            background: Paint()..color = color.withAlpha(200),
          ),
        ),
        textDirection: ui.TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(rect.left, rect.top - 16));
    }
  }

  @override
  bool shouldRepaint(_FaceOverlayPainter old) => true;
}
