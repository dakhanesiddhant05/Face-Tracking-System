import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/models.dart';

class ApiService {
  /// Returns JWT token on success, throws on failure.
  static Future<String> login(String username, String password) async {
    final response = await http.post(
      Uri.parse(AppConfig.loginUrl),
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: {'username': username, 'password': password},
    );
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      return data['access_token'] as String;
    } else if (response.statusCode == 401) {
      throw Exception('Invalid username or password');
    } else {
      throw Exception('Login failed (${response.statusCode})');
    }
  }

  /// Mark attendance for a list of detected faces.
  static Future<MarkDirectResponse> markDirect(
    List<FaceResult> faces,
    String token,
  ) async {
    final body = jsonEncode({
      'faces':
          faces
              .map(
                (f) => {
                  'db_id': f.dbId,
                  'student_id': f.studentId,
                  'name': f.name,
                  'confidence': f.confidence,
                },
              )
              .toList(),
    });

    final response = await http.post(
      Uri.parse(AppConfig.markDirectUrl),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      },
      body: body,
    );

    if (response.statusCode == 200) {
      return MarkDirectResponse.fromJson(
        jsonDecode(response.body) as Map<String, dynamic>,
      );
    } else if (response.statusCode == 401) {
      throw Exception('Unauthorized');
    } else {
      throw Exception('Mark failed (${response.statusCode})');
    }
  }
}
