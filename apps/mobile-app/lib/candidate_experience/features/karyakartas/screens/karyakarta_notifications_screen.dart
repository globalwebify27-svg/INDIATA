import 'package:flutter/material.dart';
import '../../../../shared/api/portal_api_client.dart';
import '../../../../shared/api/repositories/portal_repositories.dart';
import '../../../core/theme/candidate_theme.dart';

class KaryakartaNotificationsScreen extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;

  const KaryakartaNotificationsScreen({
    super.key,
    required this.c,
    required this.isDark,
  });

  @override
  State<KaryakartaNotificationsScreen> createState() =>
      _KaryakartaNotificationsScreenState();
}

class _KaryakartaNotificationsScreenState
    extends State<KaryakartaNotificationsScreen> {
  final _titleCtrl = TextEditingController();
  final _messageCtrl = TextEditingController();
  final _boothsCtrl = TextEditingController();

  String _category = 'CANDIDATE_ORDER';
  String _screenShortcut = 'VOTER_SLIP_DELIVERY';
  bool _requireAcknowledgment = true;
  bool _targetAll = true;
  bool _isSending = false;
  bool _isLoadingList = true;

  List<Map<String, dynamic>> _sent = [];

  @override
  void initState() {
    super.initState();
    _loadSentNotifications();
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _messageCtrl.dispose();
    _boothsCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadSentNotifications() async {
    setState(() => _isLoadingList = true);
    try {
      final res =
          await PortalRepositoryRegistry.instance.notifications.fetchSentNotifications();
      final raw = res.data;
      final list = raw is List
          ? raw
          : (raw is Map && raw['items'] is List ? raw['items'] as List : []);
      if (!mounted) return;
      setState(() {
        _sent = list
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      });
    } catch (_) {
      // Keep existing list on offline mode
    } finally {
      if (mounted) setState(() => _isLoadingList = false);
    }
  }

  Future<void> _sendBroadcast() async {
    final title = _titleCtrl.text.trim();
    final msg = _messageCtrl.text.trim();
    if (title.isEmpty || msg.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Title and message are required.')),
      );
      return;
    }

    List<int>? targetBooths;
    if (!_targetAll && _boothsCtrl.text.trim().isNotEmpty) {
      targetBooths = _boothsCtrl.text
          .split(',')
          .map((s) => int.tryParse(s.trim()))
          .whereType<int>()
          .toList();
    }

    setState(() => _isSending = true);
    try {
      await PortalRepositoryRegistry.instance.notifications.createNotification(
        title: title,
        message: msg,
        category: _category,
        screenShortcut: _screenShortcut,
        requireAcknowledgment: _requireAcknowledgment,
        targetBooths: targetBooths,
      );
      if (!mounted) return;
      _titleCtrl.clear();
      _messageCtrl.clear();
      _boothsCtrl.clear();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Color(0xFF10B981),
          content: Text('Broadcast directive dispatched to Karyakartas!'),
        ),
      );
      await _loadSentNotifications();
    } on PortalApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(backgroundColor: Colors.red, content: Text(e.message)),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Colors.red,
          content: Text('Failed to dispatch broadcast. Check network.'),
        ),
      );
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _openReceiptsDrawer(Map<String, dynamic> notif) async {
    final c = widget.c;
    final id = (notif['id'] ?? notif['notificationId'] ?? '').toString();
    List<Map<String, dynamic>> receipts = [];

    if (id.isNotEmpty) {
      try {
        final res = await PortalRepositoryRegistry.instance.notifications
            .fetchReceipts(id);
        final raw = res.data;
        final list = raw is List
            ? raw
            : (raw is Map && raw['receipts'] is List
                ? raw['receipts'] as List
                : (raw is Map && raw['items'] is List
                    ? raw['items'] as List
                    : []));
        receipts = list
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      } catch (_) {}
    }

    if (!mounted) return;
    showModalBottomSheet(
      context: context,
      backgroundColor: c.cardBg,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.65,
        builder: (_, scrollCtrl) => Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: c.borderColor,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Delivery & Read Receipts (${receipts.length})',
                      style: TextStyle(
                        color: c.textPrimary,
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: receipts.isEmpty
                  ? Center(
                      child: Text(
                        'No receipt records available yet.',
                        style: TextStyle(color: c.textSecondary, fontSize: 12),
                      ),
                    )
                  : ListView.builder(
                      controller: scrollCtrl,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: receipts.length,
                      itemBuilder: (_, i) {
                        final r = receipts[i];
                        final status = (r['status'] ?? 'DELIVERED').toString();
                        final badgeColor = status == 'ACKNOWLEDGED'
                            ? const Color(0xFF10B981)
                            : (status == 'SEEN'
                                ? c.primary
                                : const Color(0xFFF59E0B));
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            (r['karyakartaName'] ?? r['userName'] ?? 'Karyakarta')
                                .toString(),
                            style: TextStyle(
                              color: c.textPrimary,
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                            ),
                          ),
                          subtitle: Text(
                            'Booth ${(r['boothNumber'] ?? '—').toString()}',
                            style:
                                TextStyle(color: c.textSecondary, fontSize: 11),
                          ),
                          trailing: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: badgeColor.withOpacity(0.14),
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(color: badgeColor),
                            ),
                            child: Text(
                              status,
                              style: TextStyle(
                                color: badgeColor,
                                fontSize: 10,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    return Scaffold(
      backgroundColor: c.scaffoldBg,
      appBar: AppBar(
        backgroundColor: c.appBarBg,
        elevation: 0.5,
        title: Text(
          'Karyakarta Notifications',
          style: TextStyle(
            color: c.textPrimary,
            fontSize: 16,
            fontWeight: FontWeight.bold,
          ),
        ),
        actions: [
          IconButton(
            onPressed: _loadSentNotifications,
            icon: Icon(Icons.refresh_rounded, color: c.primary),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          // Compose Card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: c.cardBg,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: c.borderColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Compose Field Directive',
                  style: TextStyle(
                    color: c.textPrimary,
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _titleCtrl,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Directive Title',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _messageCtrl,
                  maxLines: 3,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Instructions for Karyakartas',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  value: _category,
                  dropdownColor: c.cardBg,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Category',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  items: const [
                    DropdownMenuItem(
                        value: 'CANDIDATE_ORDER',
                        child: Text('Candidate Priority Order')),
                    DropdownMenuItem(
                        value: 'CAMPAIGN_ANNOUNCEMENT',
                        child: Text('Campaign Announcement')),
                    DropdownMenuItem(
                        value: 'BOOTH_REMINDER',
                        child: Text('Booth Mobilization Reminder')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _category = v);
                  },
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  value: _screenShortcut,
                  dropdownColor: c.cardBg,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Deep-Link Screen Shortcut',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  items: const [
                    DropdownMenuItem(
                        value: 'NONE', child: Text('No Shortcut')),
                    DropdownMenuItem(
                        value: 'VOTER_SLIP_DELIVERY',
                        child: Text('Voter Slip Delivery')),
                    DropdownMenuItem(
                        value: 'FIELD_SURVEY_ENTRY',
                        child: Text('Doorstep Survey')),
                    DropdownMenuItem(
                        value: 'TOTAL_VOTERS_SEARCH',
                        child: Text('Voter Search')),
                    DropdownMenuItem(
                        value: 'MARK_VOTED_COUNTER',
                        child: Text('Live Polling Counter')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _screenShortcut = v);
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _requireAcknowledgment,
                  onChanged: (v) =>
                      setState(() => _requireAcknowledgment = v),
                  title: Text(
                    'Require Karyakarta Acknowledgment',
                    style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                  ),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _targetAll,
                  onChanged: (v) => setState(() => _targetAll = v),
                  title: Text(
                    'Broadcast to All Karyakartas',
                    style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                  ),
                ),
                if (!_targetAll) ...[
                  TextField(
                    controller: _boothsCtrl,
                    style: TextStyle(color: c.textPrimary, fontSize: 13),
                    decoration: InputDecoration(
                      labelText: 'Target Booth Numbers (comma-separated)',
                      hintText: '101, 102, 105',
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
                const SizedBox(height: 6),
                ElevatedButton.icon(
                  onPressed: _isSending ? null : _sendBroadcast,
                  icon: const Icon(Icons.send_rounded, size: 16),
                  label: Text(
                    _isSending ? 'Dispatching...' : 'Send Broadcast Directive',
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: c.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 18),
          Text(
            'SENT DIRECTIVES & RECEIPT AUDIT (${_sent.length})',
            style: TextStyle(
              color: c.textSecondary,
              fontSize: 11,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.8,
            ),
          ),
          const SizedBox(height: 8),

          if (_isLoadingList)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (_sent.isEmpty)
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.cardBg,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: c.borderColor),
              ),
              child: Text(
                'No directives sent yet from live backend. Compose one above to notify your field team.',
                style: TextStyle(color: c.textSecondary, fontSize: 12),
              ),
            )
          else
            ..._sent.map((n) {
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: c.cardBg,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: c.borderColor),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: c.primary.withOpacity(0.12),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            (n['category'] ?? 'ORDER').toString(),
                            style: TextStyle(
                              color: c.primary,
                              fontSize: 9.5,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: () => _openReceiptsDrawer(n),
                          child: const Text('View Receipts'),
                        ),
                      ],
                    ),
                    Text(
                      (n['title'] ?? '').toString(),
                      style: TextStyle(
                        color: c.textPrimary,
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      (n['message'] ?? '').toString(),
                      style: TextStyle(color: c.textSecondary, fontSize: 12),
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }
}
