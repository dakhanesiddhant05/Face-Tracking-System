class FaceResult {
  final int dbId;
  final String studentId;
  final String name;
  final double confidence;
  final String? className;
  final FaceLocation? location;

  const FaceResult({
    required this.dbId,
    required this.studentId,
    required this.name,
    required this.confidence,
    this.className,
    this.location,
  });

  factory FaceResult.fromJson(Map<String, dynamic> json) {
    return FaceResult(
      dbId: json['db_id'] as int,
      studentId: json['student_id'] as String,
      name: json['name'] as String,
      confidence: (json['confidence'] as num).toDouble(),
      className: json['class_name'] as String?,
      location:
          json['location'] != null
              ? FaceLocation.fromJson(json['location'] as Map<String, dynamic>)
              : null,
    );
  }
}

class FaceLocation {
  final int top;
  final int right;
  final int bottom;
  final int left;

  const FaceLocation({
    required this.top,
    required this.right,
    required this.bottom,
    required this.left,
  });

  factory FaceLocation.fromJson(Map<String, dynamic> json) {
    return FaceLocation(
      top: (json['top'] as num).toInt(),
      right: (json['right'] as num).toInt(),
      bottom: (json['bottom'] as num).toInt(),
      left: (json['left'] as num).toInt(),
    );
  }
}

class WsFrame {
  final List<FaceResult> faces;
  final int count;

  const WsFrame({required this.faces, required this.count});

  factory WsFrame.fromJson(Map<String, dynamic> json) {
    final rawFaces = json['faces'] as List<dynamic>? ?? [];
    return WsFrame(
      faces:
          rawFaces
              .map((f) => FaceResult.fromJson(f as Map<String, dynamic>))
              .toList(),
      count: (json['count'] as num?)?.toInt() ?? rawFaces.length,
    );
  }
}

class AttendanceResult {
  final String studentId;
  final String name;
  final double confidence;
  final bool alreadyMarked;
  final String? className;
  final String? sessionName;
  final bool noActiveSession;

  const AttendanceResult({
    required this.studentId,
    required this.name,
    required this.confidence,
    required this.alreadyMarked,
    this.className,
    this.sessionName,
    required this.noActiveSession,
  });

  factory AttendanceResult.fromJson(Map<String, dynamic> json) {
    return AttendanceResult(
      studentId: json['student_id'] as String,
      name: json['name'] as String,
      confidence: (json['confidence'] as num).toDouble(),
      alreadyMarked: json['already_marked'] as bool? ?? false,
      className: json['class_name'] as String?,
      sessionName: json['session_name'] as String?,
      noActiveSession: json['no_active_session'] as bool? ?? false,
    );
  }
}

class MarkDirectResponse {
  final List<AttendanceResult> recognized;
  final int totalFacesDetected;
  final int markedCount;

  const MarkDirectResponse({
    required this.recognized,
    required this.totalFacesDetected,
    required this.markedCount,
  });

  factory MarkDirectResponse.fromJson(Map<String, dynamic> json) {
    final raw = json['recognized'] as List<dynamic>? ?? [];
    return MarkDirectResponse(
      recognized:
          raw
              .map((r) => AttendanceResult.fromJson(r as Map<String, dynamic>))
              .toList(),
      totalFacesDetected: (json['total_faces_detected'] as num?)?.toInt() ?? 0,
      markedCount: (json['marked_count'] as num?)?.toInt() ?? 0,
    );
  }
}
