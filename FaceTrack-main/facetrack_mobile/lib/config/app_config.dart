class AppConfig {
  // Change this to your backend server IP/hostname
  // For Android emulator: 10.0.2.2
  // For physical device: use your machine's local IP e.g. 192.168.1.100
  static const String backendHost = String.fromEnvironment(
    'BACKEND_URL',
    defaultValue: 'http://10.0.2.2:8000',
  );

  static String get apiBase => backendHost;

  static String get wsBase => backendHost
      .replaceFirst('https://', 'wss://')
      .replaceFirst('http://', 'ws://');

  static String get loginUrl => '$apiBase/api/auth/login';
  static String get markDirectUrl => '$apiBase/api/attendance/mark-direct';
  static String wsUrl(String token) => '$wsBase/ws/camera?token=$token';
}
