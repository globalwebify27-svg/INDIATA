import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import '../data/booth_briefings_mock_data.dart';
import '../models/booth_briefing_model.dart';

class GeoBriefingResult {
  final GeoBriefingTriggerEvent? triggeredEvent;
  final String statusReason;
  final bool blockedByCooldown;
  final int? cooldownRemainingMinutes;

  const GeoBriefingResult({
    this.triggeredEvent,
    required this.statusReason,
    this.blockedByCooldown = false,
    this.cooldownRemainingMinutes,
  });
}

/// Manages real-time Haversine geofencing, per-booth cooldown de-duplication,
/// deep link resolution, and swappable GPS coordinates (Demo Simulator now,
/// native CoreLocation / LocationServices + backend /briefings/geo-check later).
class GeoBriefingService extends ChangeNotifier {
  static final GeoBriefingService _instance = GeoBriefingService._internal();
  factory GeoBriefingService() => _instance;
  GeoBriefingService._internal();

  int _cooldownMinutes = 45; // 30-60 min recommended window
  int _urbanRadiusMeters = 400; // 300-500m urban default
  int _ruralRadiusMeters = 750; // 500-1000m rural default
  bool _backgroundTrackingEnabled = true;

  double _candidateLat = 18.520430;
  double _candidateLng = 73.856740;

  final Map<String, DateTime> _lastTriggeredByBooth = {};
  final List<GeoBriefingTriggerEvent> _triggerHistory = [];
  GeoBriefingTriggerEvent? _activeNotification;

  int get cooldownMinutes => _cooldownMinutes;
  int get urbanRadiusMeters => _urbanRadiusMeters;
  int get ruralRadiusMeters => _ruralRadiusMeters;
  bool get backgroundTrackingEnabled => _backgroundTrackingEnabled;
  double get candidateLat => _candidateLat;
  double get candidateLng => _candidateLng;
  GeoBriefingTriggerEvent? get activeNotification => _activeNotification;
  List<GeoBriefingTriggerEvent> get triggerHistory => List.unmodifiable(_triggerHistory);

  /// Standard geodesic Haversine distance in meters.
  static int haversineMeters(double lat1, double lon1, double lat2, double lon2) {
    const double earthRadiusMeters = 6371000.0;
    double toRad(double deg) => deg * math.pi / 180.0;
    final dLat = toRad(lat2 - lat1);
    final dLon = toRad(lon2 - lon1);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(toRad(lat1)) *
            math.cos(toRad(lat2)) *
            math.sin(dLon / 2) *
            math.sin(dLon / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return (earthRadiusMeters * c).round();
  }

  int effectiveRadiusForBooth(BoothBriefingModel booth) {
    return booth.areaType == BoothAreaType.urban ? _urbanRadiusMeters : _ruralRadiusMeters;
  }

  void updateSettings({
    int? cooldownMinutes,
    int? urbanRadiusMeters,
    int? ruralRadiusMeters,
    bool? backgroundTrackingEnabled,
  }) {
    if (cooldownMinutes != null) _cooldownMinutes = cooldownMinutes.clamp(5, 180);
    if (urbanRadiusMeters != null) _urbanRadiusMeters = urbanRadiusMeters.clamp(50, 1000);
    if (ruralRadiusMeters != null) _ruralRadiusMeters = ruralRadiusMeters.clamp(300, 1500);
    if (backgroundTrackingEnabled != null) {
      _backgroundTrackingEnabled = backgroundTrackingEnabled;
    }
    notifyListeners();
  }

  void dismissNotification() {
    _activeNotification = null;
    notifyListeners();
  }

  void clearCooldownForBooth(String boothNumber) {
    _lastTriggeredByBooth.remove(boothNumber);
    notifyListeners();
  }

  void resetAllCooldowns() {
    _lastTriggeredByBooth.clear();
    notifyListeners();
  }

  /// Evaluates incoming GPS coordinates against all Polling Booth geofences.
  GeoBriefingResult evaluateCoordinates(
    double lat,
    double lng, {
    bool ignoreCooldown = false,
  }) {
    _candidateLat = lat;
    _candidateLng = lng;

    if (!_backgroundTrackingEnabled) {
      notifyListeners();
      return const GeoBriefingResult(
        statusReason: "Background geofencing is paused.",
      );
    }

    BoothBriefingModel? nearestInside;
    int nearestDist = 9999999;

    for (final booth in BoothBriefingsMockData.booths) {
      final dist = haversineMeters(lat, lng, booth.latitude, booth.longitude);
      final threshold = effectiveRadiusForBooth(booth);
      if (dist <= threshold && dist < nearestDist) {
        nearestDist = dist;
        nearestInside = booth;
      }
    }

    if (nearestInside == null) {
      notifyListeners();
      return const GeoBriefingResult(
        statusReason: "Outside all Polling Booth geofence radii.",
      );
    }

    final now = DateTime.now();
    final lastTrig = _lastTriggeredByBooth[nearestInside.boothNumber];
    if (!ignoreCooldown && lastTrig != null) {
      final elapsed = now.difference(lastTrig);
      if (elapsed < Duration(minutes: _cooldownMinutes)) {
        final remaining = _cooldownMinutes - elapsed.inMinutes;
        notifyListeners();
        return GeoBriefingResult(
          statusReason:
              "De-duplicated: Booth #${nearestInside.boothNumber} is in cooldown ($remaining min left).",
          blockedByCooldown: true,
          cooldownRemainingMinutes: remaining,
        );
      }
    }

    final event = GeoBriefingTriggerEvent(
      booth: nearestInside,
      distanceMeters: nearestDist,
      candidateLat: lat,
      candidateLng: lng,
      triggeredAt: now,
    );
    _lastTriggeredByBooth[nearestInside.boothNumber] = now;
    _activeNotification = event;
    _triggerHistory.insert(0, event);
    notifyListeners();

    return GeoBriefingResult(
      triggeredEvent: event,
      statusReason:
          "Triggered near Booth #${nearestInside.boothNumber} (${nearestDist}m away).",
    );
  }

  /// Demo helper: places Candidate marker ~distanceMeters away from the chosen booth
  /// and runs real Haversine + Cooldown checks.
  GeoBriefingResult simulateArrivalAtBooth(
    BoothBriefingModel booth, {
    int distanceOffsetMeters = 45,
    bool ignoreCooldown = false,
  }) {
    // 1 degree latitude ~ 111,320 meters
    final latOffset = (distanceOffsetMeters * 0.7071) / 111320.0;
    final lngOffset = (distanceOffsetMeters * 0.7071) /
        (111320.0 * math.cos(booth.latitude * math.pi / 180.0));
    return evaluateCoordinates(
      booth.latitude - latOffset,
      booth.longitude - lngOffset,
      ignoreCooldown: ignoreCooldown,
    );
  }

  /// Resolves `indiata://booth-briefing/<boothNo>` deep link into a trigger event.
  GeoBriefingTriggerEvent? resolveDeepLink(String deepLink) {
    final uri = Uri.tryParse(deepLink.trim());
    if (uri == null) return null;
    if (uri.scheme != "indiata" || uri.host != "booth-briefing") return null;
    final targetBoothNo = uri.pathSegments.isNotEmpty ? uri.pathSegments.first : "";
    if (targetBoothNo.isEmpty) return null;

    final match = BoothBriefingsMockData.booths.cast<BoothBriefingModel?>().firstWhere(
          (b) => b?.boothNumber == targetBoothNo,
          orElse: () => null,
        );
    if (match == null) return null;

    final dist = haversineMeters(
      _candidateLat,
      _candidateLng,
      match.latitude,
      match.longitude,
    );
    return GeoBriefingTriggerEvent(
      booth: match,
      distanceMeters: dist > 2000 ? 45 : dist,
      candidateLat: _candidateLat,
      candidateLng: _candidateLng,
      triggeredAt: DateTime.now(),
    );
  }
}
