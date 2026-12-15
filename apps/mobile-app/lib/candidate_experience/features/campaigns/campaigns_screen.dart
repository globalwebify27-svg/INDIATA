import 'package:flutter/material.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../core/theme/candidate_theme.dart';
import '../../core/components/status_pill.dart';
import '../../core/components/section_header.dart';
import '../subscriptions/screens/subscriptions_screen.dart';
import 'models/campaign_model.dart';
import 'data/campaign_mock_data.dart';
import 'widgets/campaign_card.dart';
import 'screens/campaign_wizard_sheet.dart';
import 'screens/campaign_detail_screen.dart';

class CampaignsScreen extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;

  const CampaignsScreen({
    super.key,
    required this.c,
    required this.isDark,
  });

  @override
  State<CampaignsScreen> createState() => _CampaignsScreenState();
}

class _CampaignsScreenState extends State<CampaignsScreen> {
  List<CampaignModel> _campaigns = [];
  int _selectedStatusIndex = 0; // 0=All, 1=Live, 2=Scheduled, 3=Completed, 4=Paused
  String _selectedChannelFilter = "All Channels";
  int _whatsappBalance = 45200;
  int _smsBalance = 120000;
  int _voiceBalance = 12400;

  final List<String> _statusTabs = ["All (5)", "Live (2)", "Scheduled (1)", "Completed (1)", "Paused (1)"];
  final List<String> _channelFilters = ["All Channels", "WhatsApp", "Bulk SMS", "AI Voice"];

  @override
  void initState() {
    super.initState();
    _campaigns = List.from(CampaignMockData.campaigns);
    _loadLiveCampaignsAndCredits();
  }

  Future<void> _loadLiveCampaignsAndCredits() async {
    final repo = PortalRepositoryRegistry.instance.dashboardCampaigns;
    try {
      final cRes = await repo.fetchCampaigns();
      final raw = cRes.data;
      final list = raw is List
          ? raw
          : (raw is Map && raw['campaigns'] is List ? raw['campaigns'] as List : []);
      if (mounted && list.isNotEmpty) {
        setState(() {
          _campaigns = list.whereType<Map>().map((item) {
            final chStr = (item['channel'] ?? 'WHATSAPP').toString().toUpperCase();
            final ch = chStr.contains('SMS')
                ? CampaignChannel.sms
                : (chStr.contains('VOICE')
                    ? CampaignChannel.aiVoice
                    : CampaignChannel.whatsapp);
            final stStr = (item['status'] ?? 'LIVE').toString().toUpperCase();
            final st = stStr.contains('PAUS')
                ? CampaignStatus.paused
                : (stStr.contains('SCHED')
                    ? CampaignStatus.scheduled
                    : (stStr.contains('COMPLET')
                        ? CampaignStatus.completed
                        : CampaignStatus.liveDispatching));
            return CampaignModel(
              id: (item['id'] ?? '').toString(),
              title: (item['title'] ?? item['name'] ?? 'Campaign').toString(),
              titleMr: (item['titleMr'] ?? item['title'] ?? 'मोहीम').toString(),
              channel: ch,
              category: CampaignCategory.manifestoVision,
              status: st,
              targetAudience: (item['targetAudience'] ?? 'Constituency').toString(),
              targetCount: int.tryParse('${item['targetCount'] ?? 1000}') ?? 1000,
              dispatchedCount: int.tryParse('${item['dispatchedCount'] ?? 0}') ?? 0,
              deliveredCount: int.tryParse('${item['deliveredCount'] ?? 0}') ?? 0,
              readCount: int.tryParse('${item['readCount'] ?? 0}') ?? 0,
              failedCount: int.tryParse('${item['failedCount'] ?? 0}') ?? 0,
              messageContent: (item['messageContent'] ?? item['message'] ?? '').toString(),
              createdDate: (item['createdAt'] ?? 'Today').toString(),
              scheduledDate: (item['scheduledAt'] ?? 'Immediate').toString(),
            );
          }).toList();
        });
      }
    } catch (_) {}

    try {
      final credRes = await repo.fetchCredits();
      if (credRes.data is Map && mounted) {
        final d = Map<String, dynamic>.from(credRes.data as Map);
        setState(() {
          _whatsappBalance = int.tryParse('${d['whatsapp'] ?? _whatsappBalance}') ?? _whatsappBalance;
          _smsBalance = int.tryParse('${d['sms'] ?? _smsBalance}') ?? _smsBalance;
          _voiceBalance = int.tryParse('${d['voice'] ?? _voiceBalance}') ?? _voiceBalance;
        });
      }
    } catch (_) {}
  }

  List<CampaignModel> get _filteredCampaigns {
    return _campaigns.where((camp) {
      if (_selectedStatusIndex == 1 && camp.status != CampaignStatus.liveDispatching) return false;
      if (_selectedStatusIndex == 2 && camp.status != CampaignStatus.scheduled) return false;
      if (_selectedStatusIndex == 3 && camp.status != CampaignStatus.completed) return false;
      if (_selectedStatusIndex == 4 && camp.status != CampaignStatus.paused) return false;

      if (_selectedChannelFilter == "WhatsApp" && camp.channel != CampaignChannel.whatsapp) return false;
      if (_selectedChannelFilter == "Bulk SMS" && camp.channel != CampaignChannel.sms) return false;
      if (_selectedChannelFilter == "AI Voice" && camp.channel != CampaignChannel.aiVoice) return false;

      return true;
    }).toList();
  }

  void _openDetail(CampaignModel camp) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => CampaignDetailScreen(
          campaign: camp,
          c: widget.c,
          onCampaignUpdated: (updated) {
            setState(() {
              final idx = _campaigns.indexWhere((x) => x.id == updated.id);
              if (idx != -1) _campaigns[idx] = updated;
            });
          },
        ),
      ),
    );
  }

  Future<void> _togglePause(CampaignModel camp) async {
    final newStatus = camp.status == CampaignStatus.liveDispatching
        ? CampaignStatus.paused
        : CampaignStatus.liveDispatching;
    try {
      await PortalRepositoryRegistry.instance.dashboardCampaigns
          .updateCampaignStatus(
        camp.id,
        newStatus == CampaignStatus.paused ? 'PAUSED' : 'LIVE',
      );
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      final idx = _campaigns.indexWhere((x) => x.id == camp.id);
      if (idx != -1) {
        _campaigns[idx] = camp.copyWith(status: newStatus);
      }
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(camp.status == CampaignStatus.liveDispatching ? "Campaign paused." : "Campaign resumed!"),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    final isDark = widget.isDark;
    final results = _filteredCampaigns;

    return Scaffold(
      backgroundColor: c.scaffoldBg,
      body: ListView(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        children: [
          // 1. MULTI-CHANNEL QUOTA CARD
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: isDark
                    ? [const Color(0xFF1E1B4B), const Color(0xFF0F2744)]
                    : [const Color(0xFFEDE9FE), Colors.white],
              ),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: isDark ? const Color(0xFF4338CA) : const Color(0xFFC4B5FD)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text("Gateway Quotas & Credit Reserves", style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: c.textPrimary)),
                    StatusPill(label: "SLA 99.9% ACTIVE", color: c.green),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    _channelBalance("WhatsApp API", "$_whatsappBalance", "Remaining", const Color(0xFF22C55E)),
                    _channelBalance("Bulk SMS", "$_smsBalance", "Remaining", const Color(0xFF3B82F6)),
                    _channelBalance("AI Voice Calls", "$_voiceBalance", "Mins Remaining", const Color(0xFF8B5CF6)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // URGENT LOW BALANCE THRESHOLD WARNING BANNER (< 5% Threshold)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: const Color(0xFFEF4444).withOpacity(0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFEF4444).withOpacity(0.4)),
            ),
            child: Row(
              children: [
                const Icon(Icons.warning_amber_rounded, color: Color(0xFFEF4444), size: 20),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        "Low Broadcast Balance (< 5% Reserve)",
                        style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.bold, color: Color(0xFFEF4444)),
                      ),
                      Text(
                        "WhatsApp credit reserves at 4.2%. Top-up now to ensure scheduled dispatches run uninterrupted.",
                        style: TextStyle(fontSize: 10, color: c.textSecondary),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                ElevatedButton(
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => SubscriptionsScreen(c: c, isDark: isDark),
                      ),
                    );
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFEF4444),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  child: const Text("Recharge Quota ↗", style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // 2. "+ Compose & Schedule Broadcast" Button
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton.icon(
              onPressed: () {
                CampaignWizardSheet.show(context, c, (newCamp) {
                  setState(() {
                    _campaigns.insert(0, newCamp);
                  });
                });
              },
              icon: const Icon(Icons.add_circle_outline, color: Colors.white, size: 20),
              label: const Text(
                "Compose & Schedule Broadcast (7-Step Wizard)",
                style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13),
              ),
              style: ElevatedButton.styleFrom(
                backgroundColor: c.primary,
                elevation: 2,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
          ),
          const SizedBox(height: 14),

          // 3. Status Tabs
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: List.generate(_statusTabs.length, (idx) {
                final isSel = _selectedStatusIndex == idx;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(_statusTabs[idx]),
                    selected: isSel,
                    selectedColor: c.primary,
                    backgroundColor: c.cardBg,
                    labelStyle: TextStyle(
                      fontSize: 11,
                      fontWeight: isSel ? FontWeight.bold : FontWeight.w500,
                      color: isSel ? Colors.white : c.textSecondary,
                    ),
                    side: BorderSide(color: isSel ? c.primary : c.cardBorder),
                    onSelected: (val) {
                      if (val) setState(() => _selectedStatusIndex = idx);
                    },
                  ),
                );
              }),
            ),
          ),
          const SizedBox(height: 8),

          // 4. Channel Filter Chips
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: _channelFilters.map((ch) {
                final isSel = _selectedChannelFilter == ch;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: FilterChip(
                    label: Text(ch),
                    selected: isSel,
                    selectedColor: c.primary.withOpacity(0.15),
                    backgroundColor: c.scaffoldBg,
                    labelStyle: TextStyle(
                      fontSize: 10.5,
                      fontWeight: isSel ? FontWeight.bold : FontWeight.w500,
                      color: isSel ? c.primary : c.textSecondary,
                    ),
                    side: BorderSide(color: isSel ? c.primary : c.cardBorder),
                    onSelected: (val) {
                      setState(() => _selectedChannelFilter = ch);
                    },
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 14),

          // 5. Section Header
          SectionHeader(
            c: c,
            title: "Active Broadcast Dispatches",
            subtitle: "Showing ${results.length} campaign dispatches",
          ),
          const SizedBox(height: 8),

          // 6. Campaign Cards List
          if (results.isNotEmpty)
            ...results.map((camp) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: CampaignCard(
                  campaign: camp,
                  c: c,
                  onTap: () => _openDetail(camp),
                  onTogglePause: () => _togglePause(camp),
                ),
              );
            })
          else
            Container(
              padding: const EdgeInsets.all(32),
              alignment: Alignment.center,
              child: Column(
                children: [
                  Icon(Icons.campaign_outlined, size: 48, color: c.textMuted),
                  const SizedBox(height: 8),
                  Text("No campaigns in this view", style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: c.textPrimary)),
                ],
              ),
            ),
          const SizedBox(height: 24),
        ],
      ),
    );
  }

  Widget _channelBalance(String name, String balance, String label, Color color) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(width: 6, height: 6, decoration: BoxDecoration(shape: BoxShape.circle, color: color)),
            const SizedBox(width: 4),
            Text(name, style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: widget.c.textSecondary)),
          ],
        ),
        const SizedBox(height: 4),
        Text(balance, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: color)),
        Text(label, style: TextStyle(fontSize: 8.5, color: widget.c.textMuted)),
      ],
    );
  }
}
