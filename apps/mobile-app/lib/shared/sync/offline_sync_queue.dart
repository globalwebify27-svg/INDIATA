import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api/repositories/portal_repositories.dart';

class QueuedFieldMutation {
  final String id;
  final String type; // 'SURVEY' | 'TURNOUT' | 'CORRECTION'
  final Map<String, dynamic> payload;
  final String createdAt;

  const QueuedFieldMutation({
    required this.id,
    required this.type,
    required this.payload,
    required this.createdAt,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'type': type,
        'payload': payload,
        'createdAt': createdAt,
      };

  factory QueuedFieldMutation.fromJson(Map<String, dynamic> json) {
    return QueuedFieldMutation(
      id: (json['id'] ?? '').toString(),
      type: (json['type'] ?? 'SURVEY').toString(),
      payload: json['payload'] is Map
          ? Map<String, dynamic>.from(json['payload'] as Map)
          : <String, dynamic>{},
      createdAt: (json['createdAt'] ?? '').toString(),
    );
  }
}

/// Persistent offline mutation queue backed by SharedPreferences.
class OfflineSyncQueue extends ChangeNotifier {
  static final OfflineSyncQueue instance = OfflineSyncQueue._internal();
  OfflineSyncQueue._internal();

  static const _kQueueKey = 'rajtantra_offline_mutation_queue';
  List<QueuedFieldMutation> _items = [];
  bool _isSyncing = false;

  List<QueuedFieldMutation> get items => List.unmodifiable(_items);
  int get pendingCount => _items.length;
  bool get isSyncing => _isSyncing;

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_kQueueKey);
      if (raw != null && raw.isNotEmpty) {
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          _items = decoded
              .whereType<Map>()
              .map((m) =>
                  QueuedFieldMutation.fromJson(Map<String, dynamic>.from(m)))
              .toList();
          notifyListeners();
        }
      }
    } catch (_) {}
  }

  Future<void> enqueue(String type, Map<String, dynamic> payload) async {
    _items.add(
      QueuedFieldMutation(
        id: '${type.toLowerCase()}-${DateTime.now().millisecondsSinceEpoch}',
        type: type,
        payload: payload,
        createdAt: DateTime.now().toIso8601String(),
      ),
    );
    await _persist();
    notifyListeners();
  }

  Future<int> flushQueue() async {
    if (_isSyncing || _items.isEmpty) return 0;
    _isSyncing = true;
    notifyListeners();

    final repos = PortalRepositoryRegistry.instance;
    final remaining = <QueuedFieldMutation>[];
    int synced = 0;

    for (final item in _items) {
      try {
        if (item.type == 'SURVEY') {
          await repos.dashboardCampaigns.submitSurvey(item.payload);
          synced++;
        } else if (item.type == 'TURNOUT') {
          await repos.voters.updateTurnout(
            voterId: (item.payload['voterId'] ?? '').toString(),
            hasVoted: item.payload['hasVoted'] == true,
            correctionReason: item.payload['reason']?.toString(),
          );
          synced++;
        } else if (item.type == 'CORRECTION') {
          await repos.workforce.proposeCorrection(item.payload);
          synced++;
        }
      } catch (_) {
        remaining.add(item);
      }
    }

    _items = remaining;
    await _persist();
    _isSyncing = false;
    notifyListeners();
    return synced;
  }

  Future<void> _persist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _kQueueKey,
        jsonEncode(_items.map((e) => e.toJson()).toList()),
      );
    } catch (_) {}
  }
}
