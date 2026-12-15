import 'package:flutter/material.dart';
import '../../../../shared/api/portal_api_client.dart';
import '../../../../shared/api/repositories/portal_repositories.dart';
import '../../../core/theme/candidate_theme.dart';
import '../models/karyakarta_app_config_model.dart';

class SettingsScreen extends StatefulWidget {
  final CandidateColors c;
  final bool isDark;

  const SettingsScreen({
    super.key,
    required this.c,
    required this.isDark,
  });

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  int _selectedTab = 0; // 0: General, 1: Notifications, 2: Slip & Campaigns, 3: Karyakarta App
  String _searchQuery = '';
  bool _hasChanges = false;
  bool _isSaving = false;
  bool _isBuildingApk = false;
  bool _isLoadingProfile = false;

  late PortalProfileSettingsData _settings;

  // Controllers synced with _settings
  final _nameEnCtrl = TextEditingController();
  final _nameLocalCtrl = TextEditingController();
  final _partyEnCtrl = TextEditingController();
  final _partyLocalCtrl = TextEditingController();
  final _symbolCtrl = TextEditingController();
  final _waPhoneCtrl = TextEditingController();
  final _helplineCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _officeCtrl = TextEditingController();
  final _constituencyCtrl = TextEditingController();
  final _electionNameCtrl = TextEditingController();
  final _pollStartCtrl = TextEditingController();
  final _pollEndCtrl = TextEditingController();

  final _slipUrlCtrl = TextEditingController();
  final _waBizCtrl = TextEditingController();
  final _smsDltCtrl = TextEditingController();
  final _smsSenderCtrl = TextEditingController();
  final _voiceCallerCtrl = TextEditingController();

  final _apkAppNameCtrl = TextEditingController();
  final _apkProjectCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _settings = PortalProfileSettingsData();
    _syncControllersFromSettings();
    _loadCentralSettings();
  }

  void _syncControllersFromSettings() {
    _nameEnCtrl.text = _settings.candidateNameEn;
    _nameLocalCtrl.text = _settings.candidateNameLocal;
    _partyEnCtrl.text = _settings.partyNameEn;
    _partyLocalCtrl.text = _settings.partyNameLocal;
    _symbolCtrl.text = _settings.votingSymbolEn;
    _waPhoneCtrl.text = _settings.primaryWhatsAppPhone;
    _helplineCtrl.text = _settings.supportHelplinePhone;
    _emailCtrl.text = _settings.officialEmail;
    _officeCtrl.text = _settings.headOfficeAddress;
    _constituencyCtrl.text = _settings.constituencyGeography;
    _electionNameCtrl.text = _settings.electionNameEn;
    _pollStartCtrl.text = _settings.pollingStartTime;
    _pollEndCtrl.text = _settings.pollingEndTime;
    _slipUrlCtrl.text = _settings.slipUrl;
    _waBizCtrl.text = _settings.whatsappBusinessNumber;
    _smsDltCtrl.text = _settings.smsDltEntityId;
    _smsSenderCtrl.text = _settings.smsSenderId;
    _voiceCallerCtrl.text = _settings.voiceCallerId;
    _apkAppNameCtrl.text = _settings.appName;
    _apkProjectCtrl.text = _settings.electionProject;
  }

  void _pullControllersIntoSettings() {
    _settings.candidateNameEn = _nameEnCtrl.text.trim();
    _settings.candidateNameLocal = _nameLocalCtrl.text.trim();
    _settings.partyNameEn = _partyEnCtrl.text.trim();
    _settings.partyNameLocal = _partyLocalCtrl.text.trim();
    _settings.votingSymbolEn = _symbolCtrl.text.trim();
    _settings.primaryWhatsAppPhone = _waPhoneCtrl.text.trim();
    _settings.supportHelplinePhone = _helplineCtrl.text.trim();
    _settings.officialEmail = _emailCtrl.text.trim();
    _settings.headOfficeAddress = _officeCtrl.text.trim();
    _settings.constituencyGeography = _constituencyCtrl.text.trim();
    _settings.electionNameEn = _electionNameCtrl.text.trim();
    _settings.pollingStartTime = _pollStartCtrl.text.trim();
    _settings.pollingEndTime = _pollEndCtrl.text.trim();
    _settings.slipUrl = _slipUrlCtrl.text.trim();
    _settings.whatsappBusinessNumber = _waBizCtrl.text.trim();
    _settings.smsDltEntityId = _smsDltCtrl.text.trim();
    _settings.smsSenderId = _smsSenderCtrl.text.trim();
    _settings.voiceCallerId = _voiceCallerCtrl.text.trim();
    _settings.appName = _apkAppNameCtrl.text.trim();
    _settings.electionProject = _apkProjectCtrl.text.trim();
  }

  Future<void> _loadCentralSettings() async {
    final repo = PortalRepositoryRegistry.instance;
    if (!repo.client.hasSession) return;
    setState(() => _isLoadingProfile = true);
    try {
      final res = await repo.dashboardCampaigns.fetchSettingsProfile();
      if (res.data is Map && mounted) {
        setState(() {
          _settings = PortalProfileSettingsData.fromBackend(
            Map<String, dynamic>.from(res.data as Map),
          );
          _syncControllersFromSettings();
          _hasChanges = false;
        });
      }
    } catch (_) {
      // Keep local defaults if offline
    } finally {
      if (mounted) setState(() => _isLoadingProfile = false);
    }
  }

  Future<void> _saveSettingsToCentralDb() async {
    _pullControllersIntoSettings();
    setState(() => _isSaving = true);
    try {
      final res = await PortalRepositoryRegistry.instance.dashboardCampaigns
          .updateSettingsProfile({'settings': _settings.toJson()});
      if (res.data is Map) {
        final d = Map<String, dynamic>.from(res.data as Map);
        _settings.configVersion =
            int.tryParse('${d['configVersion'] ?? _settings.configVersion + 1}') ??
                (_settings.configVersion + 1);
      } else {
        _settings.configVersion += 1;
      }
      if (!mounted) return;
      setState(() => _hasChanges = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF10B981),
          content: Text(
            'Synced across Candidate Web, Mobile & Karyakarta App (Config v${_settings.configVersion}).',
          ),
        ),
      );
    } on PortalApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(backgroundColor: Colors.red, content: Text(e.message)),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Color(0xFFF59E0B),
          content: Text('Updated locally (connect to server to persist centrally).'),
        ),
      );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Future<void> _triggerApkBuild() async {
    _pullControllersIntoSettings();
    if (_settings.appName.length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Application name must be at least 2 characters.')),
      );
      return;
    }
    setState(() => _isBuildingApk = true);
    try {
      final res = await PortalRepositoryRegistry.instance.dashboardCampaigns
          .triggerKaryakartaApkBuild({
        'appName': _settings.appName,
        'theme': _settings.appTheme,
        'accountType': _settings.accountType,
        'electionProject': _settings.electionProject,
        'pdfExcelImport': _settings.pdfExcelImport,
        'allowImage': _settings.allowImage,
      });
      if (!mounted) return;
      final d = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : {};
      setState(() {
        _settings.lastBuildStatus = 'READY';
        _settings.lastApkDownloadUrl =
            (d['apkDownloadUrl'] ?? _settings.lastApkDownloadUrl).toString();
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: Color(0xFF10B981),
          content: Text('White-label Karyakarta APK build queued on Central Server!'),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(backgroundColor: Colors.red, content: Text('APK build request failed: $e')),
      );
    } finally {
      if (mounted) setState(() => _isBuildingApk = false);
    }
  }

  void _openChangePasswordDialog() {
    final c = widget.c;
    final currCtrl = TextEditingController();
    final nextCtrl = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: c.cardBg,
        title: Text('Change Password', style: TextStyle(color: c.textPrimary)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: currCtrl,
              obscureText: true,
              style: TextStyle(color: c.textPrimary),
              decoration: const InputDecoration(labelText: 'Current Password'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: nextCtrl,
              obscureText: true,
              style: TextStyle(color: c.textPrimary),
              decoration:
                  const InputDecoration(labelText: 'New Password (min 6 chars)'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () async {
              final cur = currCtrl.text;
              final nxt = nextCtrl.text;
              if (cur.isEmpty || nxt.length < 6) return;
              Navigator.pop(ctx);
              try {
                await PortalRepositoryRegistry.instance.auth.changePassword(
                  currentPassword: cur,
                  newPassword: nxt,
                );
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    backgroundColor: Color(0xFF10B981),
                    content: Text('Password changed successfully.'),
                  ),
                );
              } catch (_) {
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    backgroundColor: Colors.red,
                    content: Text('Failed to change password.'),
                  ),
                );
              }
            },
            child: const Text('Update'),
          ),
        ],
      ),
    );
  }

  @override
  void dispose() {
    _nameEnCtrl.dispose();
    _nameLocalCtrl.dispose();
    _partyEnCtrl.dispose();
    _partyLocalCtrl.dispose();
    _symbolCtrl.dispose();
    _waPhoneCtrl.dispose();
    _helplineCtrl.dispose();
    _emailCtrl.dispose();
    _officeCtrl.dispose();
    _constituencyCtrl.dispose();
    _electionNameCtrl.dispose();
    _pollStartCtrl.dispose();
    _pollEndCtrl.dispose();
    _slipUrlCtrl.dispose();
    _waBizCtrl.dispose();
    _smsDltCtrl.dispose();
    _smsSenderCtrl.dispose();
    _voiceCallerCtrl.dispose();
    _apkAppNameCtrl.dispose();
    _apkProjectCtrl.dispose();
    super.dispose();
  }

  bool _matches(String keywords) {
    final q = _searchQuery.trim().toLowerCase();
    return q.isEmpty || keywords.toLowerCase().contains(q);
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.c;
    return Scaffold(
      backgroundColor: c.scaffoldBg,
      appBar: AppBar(
        backgroundColor: c.cardBg,
        elevation: 0.5,
        leading: IconButton(
          icon: Icon(Icons.arrow_back_rounded, color: c.textPrimary),
          onPressed: () => Navigator.pop(context),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Portal Settings',
              style: TextStyle(
                color: c.textPrimary,
                fontSize: 15.5,
                fontWeight: FontWeight.bold,
              ),
            ),
            Text(
              'Central Config v${_settings.configVersion}${_hasChanges ? " • Unsaved" : ""}',
              style: TextStyle(
                color: _hasChanges ? c.amber : c.textSecondary,
                fontSize: 10,
              ),
            ),
          ],
        ),
        actions: [
          TextButton.icon(
            onPressed: _isSaving ? null : _saveSettingsToCentralDb,
            icon: _isSaving
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.save_rounded, size: 17),
            label: const Text('Save', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
      body: Column(
        children: [
          // Search Bar + 4 Web-Matched Tabs
          Container(
            color: c.cardBg,
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
            child: Column(
              children: [
                TextField(
                  onChanged: (v) => setState(() => _searchQuery = v),
                  style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                  decoration: InputDecoration(
                    isDense: true,
                    hintText: 'Search settings (e.g. Slip, WhatsApp, APK, DLT, GPS)...',
                    hintStyle: TextStyle(color: c.textMuted, fontSize: 11.5),
                    prefixIcon: Icon(Icons.search_rounded, size: 18, color: c.textMuted),
                    filled: true,
                    fillColor: c.scaffoldBg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                      borderSide: BorderSide(color: c.borderColor),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _tabChip('General & Constituency', Icons.person_rounded, 0),
                      const SizedBox(width: 6),
                      _tabChip('Notifications', Icons.notifications_rounded, 1),
                      const SizedBox(width: 6),
                      _tabChip('Voter Slip & Campaigns', Icons.print_rounded, 2),
                      const SizedBox(width: 6),
                      _tabChip('Karyakarta Mobile App', Icons.smartphone_rounded, 3),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (_isLoadingProfile) const LinearProgressIndicator(minHeight: 2),
          Expanded(
            child: IndexedStack(
              index: _selectedTab,
              children: [
                _buildGeneralTab(c),
                _buildNotificationsTab(c),
                _buildSlipCampaignsTab(c),
                _buildKaryakartaMobileTab(c),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _tabChip(String label, IconData icon, int index) {
    final c = widget.c;
    final sel = _selectedTab == index;
    return InkWell(
      onTap: () => setState(() => _selectedTab = index),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
        decoration: BoxDecoration(
          color: sel ? c.primary : c.scaffoldBg,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: sel ? c.primary : c.borderColor),
        ),
        child: Row(
          children: [
            Icon(icon, size: 14, color: sel ? Colors.white : c.textSecondary),
            const SizedBox(width: 5),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: sel ? Colors.white : c.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }

  // TAB 1: GENERAL & CONSTITUENCY
  Widget _buildGeneralTab(CandidateColors c) {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        if (_matches('candidate party symbol whatsapp helpline email'))
          _sectionCard(
            c,
            'Candidate & Party Identity',
            [
              _field(c, 'Candidate Name (English)', _nameEnCtrl),
              _field(c, 'Candidate Name (Local)', _nameLocalCtrl),
              _field(c, 'Party Name (English)', _partyEnCtrl),
              _field(c, 'Party Name (Local)', _partyLocalCtrl),
              _field(c, 'Voting Symbol Label', _symbolCtrl),
              _field(c, 'Primary WhatsApp Phone', _waPhoneCtrl),
              _field(c, 'Support Helpline', _helplineCtrl),
              _field(c, 'Official Email', _emailCtrl),
              _field(c, 'Head Office Address', _officeCtrl),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _settings.showPersonFields,
                onChanged: (v) => setState(() {
                  _settings.showPersonFields = v;
                  _hasChanges = true;
                }),
                title: Text(
                  'Show Panel Person Fields (Multi-Member)',
                  style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                ),
              ),
            ],
          ),
        if (_matches('election constituency polling geography time'))
          _sectionCard(
            c,
            'Election & Constituency Scope',
            [
              _field(c, 'Constituency Geography', _constituencyCtrl),
              _field(c, 'Election Name', _electionNameCtrl),
              Row(
                children: [
                  Expanded(child: _field(c, 'Polling Start', _pollStartCtrl)),
                  const SizedBox(width: 10),
                  Expanded(child: _field(c, 'Polling End', _pollEndCtrl)),
                ],
              ),
            ],
          ),
        if (_matches('language ai copilot security password two factor'))
          _sectionCard(
            c,
            'Language, AI & Account Security',
            [
              DropdownButtonFormField<String>(
                value: _settings.portalLanguage,
                dropdownColor: c.cardBg,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Portal Language'),
                items: const [
                  DropdownMenuItem(value: 'English', child: Text('English')),
                  DropdownMenuItem(
                      value: 'मराठी (Marathi)', child: Text('मराठी (Marathi)')),
                  DropdownMenuItem(
                      value: 'हिन्दी (Hindi)', child: Text('हिन्दी (Hindi)')),
                ],
                onChanged: (v) {
                  if (v != null) {
                    setState(() {
                      _settings.portalLanguage = v;
                      _hasChanges = true;
                    });
                  }
                },
              ),
              const SizedBox(height: 8),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _settings.aiCopilotEnabled,
                onChanged: (v) => setState(() {
                  _settings.aiCopilotEnabled = v;
                  _hasChanges = true;
                }),
                title: Text(
                  'Enable AI Strategic Copilot',
                  style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                ),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _settings.twoFactorEnabled,
                onChanged: (v) => setState(() {
                  _settings.twoFactorEnabled = v;
                  _hasChanges = true;
                }),
                title: Text(
                  'Enforce Two-Factor Login Guard',
                  style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                ),
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: _openChangePasswordDialog,
                icon: const Icon(Icons.password_rounded, size: 16),
                label: const Text('Change Account Password'),
              ),
            ],
          ),
      ],
    );
  }

  // TAB 2: NOTIFICATIONS MATRIX
  Widget _buildNotificationsTab(CandidateColors c) {
    final rows = _settings.moduleNotifications
        .where((r) => _matches('${r.label} ${r.description}'))
        .toList();
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        _sectionCard(
          c,
          'Compulsory System Alerts (Locked ON)',
          [
            Text(
              'Subscription renewals, quota approvals, and unrecognized device security alerts stay active across Web & Mobile.',
              style: TextStyle(color: c.textSecondary, fontSize: 12),
            ),
          ],
        ),
        _sectionCard(
          c,
          'Per-Module Notification Matrix',
          [
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(
                  onPressed: () => setState(() {
                    for (final r in _settings.moduleNotifications) {
                      r.webPortal = true;
                      r.mobileWhatsApp = true;
                    }
                    _hasChanges = true;
                  }),
                  child: const Text('Enable All'),
                ),
                TextButton(
                  onPressed: () => setState(() {
                    for (final r in _settings.moduleNotifications) {
                      r.webPortal = false;
                      r.mobileWhatsApp = false;
                    }
                    _hasChanges = true;
                  }),
                  child: const Text('Disable All'),
                ),
              ],
            ),
            ...rows.map((r) => Container(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: BoxDecoration(
                    border: Border(
                      bottom: BorderSide(color: c.borderColor.withOpacity(0.5)),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        r.label,
                        style: TextStyle(
                          color: c.textPrimary,
                          fontWeight: FontWeight.bold,
                          fontSize: 12.5,
                        ),
                      ),
                      Text(
                        r.description,
                        style: TextStyle(color: c.textSecondary, fontSize: 10.5),
                      ),
                      Row(
                        children: [
                          Checkbox(
                            value: r.webPortal,
                            onChanged: (v) => setState(() {
                              r.webPortal = v ?? false;
                              _hasChanges = true;
                            }),
                          ),
                          Text('Web Portal',
                              style: TextStyle(color: c.textPrimary, fontSize: 11)),
                          const SizedBox(width: 16),
                          Checkbox(
                            value: r.mobileWhatsApp,
                            onChanged: (v) => setState(() {
                              r.mobileWhatsApp = v ?? false;
                              _hasChanges = true;
                            }),
                          ),
                          Text('Mobile / WhatsApp',
                              style: TextStyle(color: c.textPrimary, fontSize: 11)),
                        ],
                      ),
                    ],
                  ),
                )),
          ],
        ),
      ],
    );
  }

  // TAB 3: VOTER SLIP DESIGNER & CAMPAIGNS
  Widget _buildSlipCampaignsTab(CandidateColors c) {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        if (_matches('voter slip thermal 58mm 80mm a6 border qr timings preview'))
          _sectionCard(
            c,
            'Voter Slip Designer & Live Preview',
            [
              Wrap(
                spacing: 8,
                children: ['58mm', '80mm', 'A6'].map((preset) {
                  return ChoiceChip(
                    label: Text(preset),
                    selected: _settings.printerPreset == preset,
                    onSelected: (_) => setState(() {
                      _settings.printerPreset = preset;
                      _settings.slipWidthMm =
                          preset == '58mm' ? 58 : (preset == '80mm' ? 80 : 105);
                      _hasChanges = true;
                    }),
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              _field(c, 'Verification Slip URL', _slipUrlCtrl),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                value: _settings.showOuterBorder,
                onChanged: (v) => setState(() {
                  _settings.showOuterBorder = v;
                  _hasChanges = true;
                }),
                title: Text('Show Outer Border',
                    style: TextStyle(color: c.textPrimary, fontSize: 12)),
              ),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                value: _settings.showCandidatePhotoSymbol,
                onChanged: (v) => setState(() {
                  _settings.showCandidatePhotoSymbol = v;
                  _hasChanges = true;
                }),
                title: Text('Show Candidate Name & Voting Symbol',
                    style: TextStyle(color: c.textPrimary, fontSize: 12)),
              ),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                value: _settings.showPollingTimings,
                onChanged: (v) => setState(() {
                  _settings.showPollingTimings = v;
                  _hasChanges = true;
                }),
                title: Text('Show Polling Timings & QR Code',
                    style: TextStyle(color: c.textPrimary, fontSize: 12)),
              ),
              const SizedBox(height: 8),
              // Live Thermal Slip Preview
              Center(
                child: Container(
                  width: _settings.printerPreset == '58mm'
                      ? 220
                      : (_settings.printerPreset == '80mm' ? 280 : 320),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(6),
                    border: _settings.showOuterBorder
                        ? Border.all(color: Colors.black87, width: 1.5)
                        : null,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      if (_settings.showCandidatePhotoSymbol)
                        Text(
                          '${_nameEnCtrl.text} (${_symbolCtrl.text})',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Colors.black,
                            fontWeight: FontWeight.w900,
                            fontSize: 12,
                          ),
                        ),
                      const Divider(color: Colors.black54),
                      const Text(
                        'SAMPLE VOTER • EPIC: MH/04/101/00234\nBooth #101 • Serial #42 • House #142',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Colors.black87, fontSize: 10),
                      ),
                      if (_settings.showPollingTimings) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Voting Hours: ${_pollStartCtrl.text} - ${_pollEndCtrl.text}',
                          style: const TextStyle(
                              color: Colors.black54, fontSize: 9.5),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        if (_matches('whatsapp sms dlt voice ivr caller'))
          _sectionCard(
            c,
            'WhatsApp, SMS (DLT) & AI Voice Channels',
            [
              _field(c, 'WhatsApp Business Number', _waBizCtrl),
              _field(c, 'SMS DLT Entity ID', _smsDltCtrl),
              _field(c, 'SMS Sender ID (6 chars)', _smsSenderCtrl),
              _field(c, 'AI Voice Outbound Caller ID', _voiceCallerCtrl),
              SwitchListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                value: _settings.autoStopOnStopReply,
                onChanged: (v) => setState(() {
                  _settings.autoStopOnStopReply = v;
                  _hasChanges = true;
                }),
                title: Text('Auto Opt-Out on STOP Reply',
                    style: TextStyle(color: c.textPrimary, fontSize: 12)),
              ),
            ],
          ),
      ],
    );
  }

  // TAB 4: KARYAKARTA MOBILE APP & APK BUILDER
  Widget _buildKaryakartaMobileTab(CandidateColors c) {
    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        if (_matches('apk app builder theme project'))
          _sectionCard(
            c,
            'White-Label Karyakarta APK Builder',
            [
              _field(c, 'Application Name (English)', _apkAppNameCtrl),
              _field(c, 'Election Project Name', _apkProjectCtrl),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: _settings.appTheme,
                      dropdownColor: c.cardBg,
                      style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                      decoration: const InputDecoration(labelText: 'Theme'),
                      items: const ['Orange', 'Blue', 'Green', 'Saffron', 'Purple']
                          .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) {
                          setState(() {
                            _settings.appTheme = v;
                            _hasChanges = true;
                          });
                        }
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: _settings.accountType,
                      dropdownColor: c.cardBg,
                      style: TextStyle(color: c.textPrimary, fontSize: 12.5),
                      decoration: const InputDecoration(labelText: 'Account Type'),
                      items: const ['SALE', 'DEMO']
                          .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) {
                          setState(() {
                            _settings.accountType = v;
                            _hasChanges = true;
                          });
                        }
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              ElevatedButton.icon(
                onPressed: _isBuildingApk ? null : _triggerApkBuild,
                icon: const Icon(Icons.android_rounded, size: 17),
                label: Text(_isBuildingApk
                    ? 'Queuing Build...'
                    : 'Generate White-Label APK (${_settings.lastBuildStatus})'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: Colors.white,
                ),
              ),
            ],
          ),
        if (_matches('modules gps privacy security printer offline survey'))
          _sectionCard(
            c,
            'Remote Karyakarta App Controls (Synced to Field App)',
            [
              _toggle(c, 'Field Survey Entry', _settings.modFieldSurvey,
                  (v) => _settings.modFieldSurvey = v),
              _toggle(c, 'Voter Slip Printing & Share', _settings.modSlipPrint,
                  (v) => _settings.modSlipPrint = v),
              _toggle(c, 'Strict Booth-Range Enforcement',
                  _settings.modStrictBoothEnforcement,
                  (v) => _settings.modStrictBoothEnforcement = v),
              _toggle(c, 'Offline SQLite Booth Caching',
                  _settings.modOfflineCaching,
                  (v) => _settings.modOfflineCaching = v),
              _toggle(c, 'Mask Voter Mobile Numbers',
                  _settings.secMaskVoterMobiles,
                  (v) => _settings.secMaskVoterMobiles = v),
              _toggle(c, 'Mandatory GPS Tagging on Surveys',
                  _settings.fieldMandatoryGps,
                  (v) => _settings.fieldMandatoryGps = v),
              _toggle(c, 'Household Bulk Survey Mode',
                  _settings.fieldBulkSurvey,
                  (v) => _settings.fieldBulkSurvey = v),
            ],
          ),
      ],
    );
  }

  Widget _toggle(
    CandidateColors c,
    String title,
    bool value,
    ValueChanged<bool> setter,
  ) {
    return SwitchListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      value: value,
      activeColor: c.primary,
      onChanged: (v) => setState(() {
        setter(v);
        _hasChanges = true;
      }),
      title: Text(title, style: TextStyle(color: c.textPrimary, fontSize: 12)),
    );
  }

  Widget _field(
    CandidateColors c,
    String label,
    TextEditingController controller,
  ) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: TextField(
        controller: controller,
        onChanged: (_) {
          if (!_hasChanges) setState(() => _hasChanges = true);
        },
        style: TextStyle(color: c.textPrimary, fontSize: 12.5),
        decoration: InputDecoration(
          isDense: true,
          labelText: label,
          labelStyle: TextStyle(color: c.textSecondary, fontSize: 11.5),
          filled: true,
          fillColor: c.scaffoldBg,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(10),
            borderSide: BorderSide(color: c.borderColor),
          ),
        ),
      ),
    );
  }

  Widget _sectionCard(
    CandidateColors c,
    String title,
    List<Widget> children,
  ) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.cardBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: c.borderColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            title,
            style: TextStyle(
              color: c.textPrimary,
              fontSize: 13.5,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 10),
          ...children,
        ],
      ),
    );
  }
}
