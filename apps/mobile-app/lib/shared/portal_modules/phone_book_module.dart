import 'package:flutter/material.dart';
import '../api/repositories/portal_repositories.dart';
import '../design_system/portal_tokens.dart';

class SharedPhoneBookContact {
  final String id;
  final String name;
  final String phone;
  final String subtitle; // Designation / Relation / Booth & House
  final String category;
  final String ownerRole; // 'CANDIDATE' | 'KARYAKARTA'
  final String syncedFrom; // 'Candidate Directory' | 'Karyakarta Sync' | 'Voter Roll' | 'Manual Entry'
  final bool isMappedToVoter;
  final String boothNumber;

  const SharedPhoneBookContact({
    required this.id,
    required this.name,
    required this.phone,
    required this.subtitle,
    required this.category,
    required this.ownerRole,
    required this.syncedFrom,
    this.isMappedToVoter = true,
    this.boothNumber = '101',
  });
}

/// Pure helpers for Cross-Portal Phone Book integration (Decision #7 parity).
class PhoneBookLogicHelper {
  static String normalizePhoneKey(String raw) {
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    if (digits.length > 10) {
      return digits.substring(digits.length - 10);
    }
    return digits;
  }

  static Map<String, int> countDuplicatePhones(
      List<SharedPhoneBookContact> contacts) {
    final counts = <String, int>{};
    for (final c in contacts) {
      final key = normalizePhoneKey(c.phone);
      if (key.isEmpty) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }

  static String maskPhone(String raw) {
    final key = normalizePhoneKey(raw);
    if (key.length < 4) return '******';
    return 'XXXXXX${key.substring(key.length - 4)}';
  }

  static String buildCsvExport(
    List<SharedPhoneBookContact> contacts, {
    bool maskPhones = false,
  }) {
    final buf = StringBuffer();
    buf.writeln('Name,Phone,Owner,SyncedFrom,Booth,MappedToVoter');
    for (final c in contacts) {
      final safeName = c.name.replaceAll('"', '""');
      final ph = maskPhones ? maskPhone(c.phone) : c.phone;
      buf.writeln(
        '"$safeName","$ph","${c.ownerRole}","${c.syncedFrom}","${c.boothNumber}","${c.isMappedToVoter}"',
      );
    }
    return buf.toString();
  }

  static String buildVcfExport(List<SharedPhoneBookContact> contacts) {
    final buf = StringBuffer();
    for (final c in contacts) {
      buf.writeln('BEGIN:VCARD');
      buf.writeln('VERSION:3.0');
      buf.writeln('FN:${c.name}');
      buf.writeln('TEL;TYPE=CELL:${c.phone}');
      buf.writeln('NOTE:${c.ownerRole} (${c.syncedFrom}) • Booth ${c.boothNumber}');
      buf.writeln('END:VCARD');
    }
    return buf.toString();
  }
}

class SharedPhoneBookView extends StatefulWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final List<SharedPhoneBookContact> initialContacts;
  final bool wrapInScaffold;
  final String title;

  const SharedPhoneBookView({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    required this.initialContacts,
    this.wrapInScaffold = true,
    this.title = 'Phone Book Directory',
  });

  @override
  State<SharedPhoneBookView> createState() => _SharedPhoneBookViewState();
}

class _SharedPhoneBookViewState extends State<SharedPhoneBookView> {
  late List<SharedPhoneBookContact> _contacts;
  String _search = '';
  int _tab = 0; // 0: All, 1: Voter Directory, 2: Unmapped
  String _ownerFilter = 'ALL'; // ALL | CANDIDATE | KARYAKARTA
  bool _duplicatesOnly = false;

  @override
  void initState() {
    super.initState();
    _contacts = PortalRepositoryRegistry.instance.client.hasSession
        ? [] : List.from(widget.initialContacts);
    _syncLiveContacts();
  }

  Future<void> _syncLiveContacts() async {
    final repo = PortalRepositoryRegistry.instance;
    if (!repo.client.hasSession) return;
    try {
      final list = <dynamic>[];
      var page = 1;
      var totalPages = 1;
      do {
        final res = await repo.operations.fetchPhoneBookContacts(page: page++);
        if (!res.success) throw Exception(res.message);
        final raw = res.data;
        if (raw is List) {
          list.addAll(raw);
        } else {
          list.addAll(raw['contacts'] as List);
          totalPages = (raw['meta']?['totalPages'] as int?) ?? 1;
        }
      } while (page <= totalPages && mounted);
      if (mounted) {
        setState(() {
          _contacts = list.whereType<Map>().map((m) {
            return SharedPhoneBookContact(
              id: (m['id'] ?? '').toString(),
              name: (m['name'] ?? 'Contact').toString(),
              phone: (m['phone'] ?? '').toString(),
              subtitle: [m['familyName'], m['linkedEpicId'], m['notes']]
                  .where((value) => value != null && value.toString().isNotEmpty).join(' • '),
              category: m['linkedVoterId'] != null ? 'Voter Directory' : 'Unmapped',
              ownerRole: (m['ownerRole'] ?? 'CANDIDATE').toString(),
              syncedFrom: (m['syncedFrom'] ?? 'Live Backend').toString(),
              isMappedToVoter: m['linkedVoterId'] != null,
              boothNumber: (m['boothNumber'] ?? '—').toString(),
            );
          }).toList();
        });
      }
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  void _openAddManualModal() {
    final t = widget.tokens;
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final noteCtrl = TextEditingController();
    final boothCtrl = TextEditingController();
    final epicCtrl = TextEditingController();
    final familyCtrl = TextEditingController();
    var saving = false;
    String? formError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(PortalRadius.modal)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            16,
            16,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Add Manual Contact (Synced Cross-Portal)',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.bold,
                  color: t.textPrimary,
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: nameCtrl,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Full Name *'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                style: TextStyle(color: t.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Mobile Number *'),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: noteCtrl,
                      style: TextStyle(color: t.textPrimary, fontSize: 13),
                      decoration: const InputDecoration(labelText: 'Role / Note'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: boothCtrl,
                      style: TextStyle(color: t.textPrimary, fontSize: 13),
                      decoration: const InputDecoration(labelText: 'Booth #'),
                    ),
                  ),
                ],
              ),
              TextField(controller: familyCtrl, maxLength: 150,
                decoration: const InputDecoration(labelText: 'Family Name')),
              TextField(controller: epicCtrl, maxLength: 30,
                textCapitalization: TextCapitalization.characters,
                decoration: const InputDecoration(labelText: 'EPIC / Voter ID')),
              const SizedBox(height: 10),
              if (formError != null) Text(formError!, style: const TextStyle(color: Colors.red)),
              ElevatedButton(
                onPressed: saving ? null : () async {
                  if (nameCtrl.text.trim().isEmpty ||
                      phoneCtrl.text.replaceAll(RegExp(r'[^0-9]'), '').length < 7) {
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
                      content: Text('Enter a name and a valid phone number.')));
                    return;
                  }
                  final name = nameCtrl.text.trim();
                  final phone = phoneCtrl.text.trim();
                  final note = noteCtrl.text.trim();
                  final booth = boothCtrl.text.trim();
                  setModalState(() => saving = true);
                  try {
                    final result = await PortalRepositoryRegistry.instance.operations
                        .createManualContact(
                      name: name, phone: phone, boothNumber: booth, notes: note,
                      familyName: familyCtrl.text, linkedEpicId: epicCtrl.text,
                    );
                    if (!result.success) throw Exception(result.message);
                  } catch (error) {
                    if (modalCtx.mounted) {
                      setModalState(() {
                        saving = false;
                        formError = error.toString();
                      });
                    }
                    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
                    return;
                  }
                  if (!mounted) return;
                  await _syncLiveContacts();
                  if (!ctx.mounted || !mounted) return;
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      backgroundColor: t.secondary,
                      content: Text(
                        'Saved contact with Owner: ${widget.isCandidateMode ? "CANDIDATE" : "KARYAKARTA"}.',
                      ),
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(backgroundColor: t.primary),
                child: const Text(
                  'Save & Sync Contact',
                  style: TextStyle(
                      color: Colors.white, fontWeight: FontWeight.bold),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openCombinedExportSheet(List<SharedPhoneBookContact> filtered) {
    final t = widget.tokens;
    var format = 'CSV';
    var maskForPrivacy = !widget.isCandidateMode;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: t.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(PortalRadius.modal)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) {
          final payload = format == 'CSV'
              ? PhoneBookLogicHelper.buildCsvExport(
                  filtered,
                  maskPhones: maskForPrivacy,
                )
              : PhoneBookLogicHelper.buildVcfExport(filtered);
          return Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Combined Phone Book Export (${filtered.length})',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: ['CSV', 'VCF'].map((fmt) {
                    final sel = format == fmt;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(fmt),
                        selected: sel,
                        selectedColor: t.primary,
                        labelStyle: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: sel ? Colors.white : t.textPrimary,
                        ),
                        onSelected: (_) => setModalState(() => format = fmt),
                      ),
                    );
                  }).toList(),
                ),
                if (format == 'CSV')
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: maskForPrivacy,
                    activeColor: t.secondary,
                    title: Text(
                      'Mask Phone Digits (DPDP Privacy)',
                      style: TextStyle(fontSize: 12, color: t.textPrimary),
                    ),
                    onChanged: (v) => setModalState(() => maskForPrivacy = v),
                  ),
                Container(
                  constraints: const BoxConstraints(maxHeight: 150),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: t.surfaceElevated,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: t.border),
                  ),
                  child: SingleChildScrollView(
                    child: Text(
                      payload,
                      style: TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 10,
                        color: t.textPrimary,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  onPressed: () {
                    Navigator.pop(ctx);
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        backgroundColor: t.secondary,
                        content: Text(
                          'Exported ${filtered.length} contact(s) in $format format.',
                        ),
                      ),
                    );
                  },
                  icon: const Icon(Icons.download_rounded,
                      size: 16, color: Colors.white),
                  label: Text(
                    'Download $format Export',
                    style: const TextStyle(
                        color: Colors.white, fontWeight: FontWeight.bold),
                  ),
                  style: ElevatedButton.styleFrom(backgroundColor: t.primary),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.tokens;
    final dupCounts = PhoneBookLogicHelper.countDuplicatePhones(_contacts);

    final filtered = _contacts.where((c) {
      if (_tab == 1 && !c.isMappedToVoter) return false;
      if (_tab == 2 && c.isMappedToVoter) return false;
      if (_ownerFilter != 'ALL' && c.ownerRole != _ownerFilter) return false;
      if (_duplicatesOnly) {
        final key = PhoneBookLogicHelper.normalizePhoneKey(c.phone);
        if ((dupCounts[key] ?? 0) <= 1) return false;
      }
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        return c.name.toLowerCase().contains(q) ||
            c.phone.toLowerCase().contains(q) ||
            c.subtitle.toLowerCase().contains(q) ||
            c.syncedFrom.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final body = Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  onChanged: (v) => setState(() => _search = v),
                  style: TextStyle(color: t.textPrimary, fontSize: 12.5),
                  decoration: InputDecoration(
                    hintText: 'Search Name, Phone, Owner, Sync Source...',
                    hintStyle: TextStyle(color: t.textSecondary, fontSize: 12),
                    prefixIcon:
                        Icon(Icons.search, size: 18, color: t.textSecondary),
                    filled: true,
                    fillColor: t.cardBg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(PortalRadius.control),
                      borderSide: BorderSide(color: t.border),
                    ),
                    contentPadding: const EdgeInsets.symmetric(vertical: 8),
                  ),
                ),
              ),
              const SizedBox(width: 6),
              IconButton(
                onPressed: _openAddManualModal,
                tooltip: 'Add Manual Contact',
                icon: Icon(Icons.person_add_alt_1_rounded, color: t.primary),
              ),
              IconButton(
                onPressed: () => _openCombinedExportSheet(filtered),
                tooltip: 'Export CSV / VCF',
                icon: Icon(Icons.download_rounded, color: t.secondary),
              ),
            ],
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              ChoiceChip(
                label: Text('All (${_contacts.length})'),
                selected: _tab == 0,
                selectedColor: t.primary,
                labelStyle: TextStyle(
                  fontSize: 11,
                  color: _tab == 0 ? Colors.white : t.textPrimary,
                ),
                onSelected: (_) => setState(() => _tab = 0),
              ),
              const SizedBox(width: 6),
              ChoiceChip(
                label: const Text('Voter Directory'),
                selected: _tab == 1,
                selectedColor: t.primary,
                labelStyle: TextStyle(
                  fontSize: 11,
                  color: _tab == 1 ? Colors.white : t.textPrimary,
                ),
                onSelected: (_) => setState(() => _tab = 1),
              ),
              const SizedBox(width: 6),
              ChoiceChip(
                label: const Text('Unmapped'),
                selected: _tab == 2,
                selectedColor: t.primary,
                labelStyle: TextStyle(
                  fontSize: 11,
                  color: _tab == 2 ? Colors.white : t.textPrimary,
                ),
                onSelected: (_) => setState(() => _tab = 2),
              ),
              const SizedBox(width: 8),
              FilterChip(
                label: const Text('Duplicates Only'),
                selected: _duplicatesOnly,
                selectedColor: t.warning.withOpacity(0.22),
                labelStyle: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.bold,
                  color: _duplicatesOnly ? t.warning : t.textSecondary,
                ),
                onSelected: (v) => setState(() => _duplicatesOnly = v),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Row(
            children: [
              Text('Owner:',
                  style: TextStyle(fontSize: 10.5, color: t.textSecondary)),
              const SizedBox(width: 6),
              ...['ALL', 'CANDIDATE', 'KARYAKARTA'].map((own) {
                final sel = _ownerFilter == own;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(
                      own == 'ALL'
                          ? 'All Owners'
                          : (own == 'CANDIDATE' ? 'Candidate' : 'Karyakarta'),
                    ),
                    selected: sel,
                    selectedColor: t.primary,
                    labelStyle: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                      color: sel ? Colors.white : t.textPrimary,
                    ),
                    onSelected: (_) => setState(() => _ownerFilter = own),
                  ),
                );
              }),
            ],
          ),
        ),
        Expanded(
          child: filtered.isEmpty
              ? Center(
                  child: Text(
                    'No contacts match this filter.',
                    style: TextStyle(color: t.textSecondary, fontSize: 12),
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: filtered.length,
                  itemBuilder: (ctx, idx) {
                    final c = filtered[idx];
                    final key = PhoneBookLogicHelper.normalizePhoneKey(c.phone);
                    final dupCount = dupCounts[key] ?? 1;
                    final ownerColor =
                        c.ownerRole == 'CANDIDATE' ? t.primary : t.secondary;

                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: t.cardBg,
                        borderRadius: BorderRadius.circular(PortalRadius.card),
                        border: Border.all(color: t.border),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 18,
                            backgroundColor: ownerColor.withOpacity(0.14),
                            child: Text(
                              c.name.isNotEmpty ? c.name[0].toUpperCase() : '?',
                              style: TextStyle(
                                color: ownerColor,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Wrap(
                                  spacing: 5,
                                  runSpacing: 4,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    Text(
                                      c.name,
                                      style: TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 13,
                                        color: t.textPrimary,
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 6, vertical: 1.5),
                                      decoration: BoxDecoration(
                                        color: ownerColor.withOpacity(0.12),
                                        borderRadius: BorderRadius.circular(5),
                                      ),
                                      child: Text(
                                        c.ownerRole,
                                        style: TextStyle(
                                          fontSize: 8.5,
                                          fontWeight: FontWeight.w800,
                                          color: ownerColor,
                                        ),
                                      ),
                                    ),
                                    if (dupCount > 1)
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 6, vertical: 1.5),
                                        decoration: BoxDecoration(
                                          color: t.warning.withOpacity(0.14),
                                          borderRadius:
                                              BorderRadius.circular(5),
                                          border: Border.all(
                                              color: t.warning, width: 0.7),
                                        ),
                                        child: Text(
                                          '${dupCount}x DUPLICATE',
                                          style: TextStyle(
                                            fontSize: 8,
                                            fontWeight: FontWeight.w900,
                                            color: t.warning,
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${c.phone} • Synced: ${c.syncedFrom}',
                                  style: TextStyle(
                                      fontSize: 10.5, color: t.textSecondary),
                                ),
                                Text(
                                  '${c.subtitle} • Booth #${c.boothNumber}',
                                  style: TextStyle(
                                      fontSize: 10, color: t.textMuted),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            icon: Icon(Icons.call, color: t.secondary, size: 19),
                            onPressed: () {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text('Calling ${c.name} (${c.phone})...'),
                                ),
                              );
                            },
                          ),
                        ],
                      ),
                    );
                  },
                ),
        ),
      ],
    );

    if (!widget.wrapInScaffold) return body;
    return Scaffold(
      backgroundColor: t.scaffoldBg,
      appBar: AppBar(
        backgroundColor: t.appBarBg,
        elevation: 0.5,
        title: Text(
          widget.title,
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: t.textPrimary,
          ),
        ),
      ),
      body: body,
    );
  }
}
