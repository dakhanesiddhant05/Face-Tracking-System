import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../config/app_config.dart';
import '../models/models.dart';

enum WsStatus { connecting, open, closed }

class CameraWebSocket {
  WebSocketChannel? _channel;
  Timer? _reconnectTimer;
  bool _disposed = false;

  final void Function(WsFrame frame) onFrame;
  final void Function(WsStatus status) onStatus;
  final String token;

  CameraWebSocket({
    required this.token,
    required this.onFrame,
    required this.onStatus,
  });

  void connect() {
    if (_disposed) return;
    onStatus(WsStatus.connecting);
    try {
      _channel = WebSocketChannel.connect(Uri.parse(AppConfig.wsUrl(token)));
      _channel!.stream.listen(
        (data) {
          if (_disposed) return;
          try {
            final json = jsonDecode(data as String) as Map<String, dynamic>;
            onFrame(WsFrame.fromJson(json));
          } catch (_) {
            // Ignore malformed frames
          }
        },
        onDone: _handleDisconnect,
        onError: (_) => _handleDisconnect(),
        cancelOnError: false,
      );
      onStatus(WsStatus.open);
    } catch (_) {
      _handleDisconnect();
    }
  }

  void sendFrame(String base64Jpeg) {
    if (_channel == null) return;
    try {
      _channel!.sink.add(jsonEncode({'frame': base64Jpeg}));
    } catch (_) {}
  }

  void _handleDisconnect() {
    if (_disposed) return;
    onStatus(WsStatus.closed);
    _channel = null;
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(const Duration(seconds: 3), () {
      if (!_disposed) connect();
    });
  }

  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _channel?.sink.close();
    _channel = null;
  }
}
