import 'package:flutter/material.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../../shared/sync/offline_sync_queue.dart';
import '../../karyakarta_experience.dart';

class KaryakartaVoterModals {
  static Future<void> showCreateVoterModal({
    required BuildContext context,
    required AppThemeColors c,
    required String defaultBooth,
    required void Function(VoterItem created) onCreated,
  }) async {
    final nameCtrl = TextEditingController();
    final marathiCtrl = TextEditingController();
    final epicCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final houseCtrl = TextEditingController();
    final boothCtrl = TextEditingController(text: defaultBooth);
    final ageCtrl = TextEditingController(text: '30');
    String gender = 'MALE';
    bool isSaving = false;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            18,
            18,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Enroll Missing Voter',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: c.textPrimary,
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: nameCtrl,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: const InputDecoration(labelText: 'Full Name *'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: marathiCtrl,
                  style: TextStyle(color: c.textPrimary, fontSize: 13),
                  decoration: const InputDecoration(
                    labelText: 'Marathi Name (Optional)',
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: epicCtrl,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration:
                            const InputDecoration(labelText: 'EPIC ID *'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: boothCtrl,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration:
                            const InputDecoration(labelText: 'Booth # *'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: phoneCtrl,
                        keyboardType: TextInputType.phone,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration:
                            const InputDecoration(labelText: 'Mobile Number'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: ageCtrl,
                        keyboardType: TextInputType.number,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration: const InputDecoration(labelText: 'Age'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: houseCtrl,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration:
                            const InputDecoration(labelText: 'House No'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        value: gender,
                        dropdownColor: c.cardBg,
                        style: TextStyle(color: c.textPrimary, fontSize: 13),
                        decoration: const InputDecoration(labelText: 'Gender'),
                        items: const [
                          DropdownMenuItem(value: 'MALE', child: Text('Male')),
                          DropdownMenuItem(
                              value: 'FEMALE', child: Text('Female')),
                          DropdownMenuItem(
                              value: 'OTHER', child: Text('Other')),
                        ],
                        onChanged: (v) {
                          if (v != null) setModalState(() => gender = v);
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: isSaving
                      ? null
                      : () async {
                          final name = nameCtrl.text.trim();
                          final epic = epicCtrl.text.trim();
                          if (name.isEmpty || epic.isEmpty) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content:
                                    Text('Voter name and EPIC ID are required.'),
                              ),
                            );
                            return;
                          }
                          setModalState(() => isSaving = true);
                          final booth = boothCtrl.text.trim().isEmpty
                              ? defaultBooth
                              : boothCtrl.text.trim();
                          final age = int.tryParse(ageCtrl.text.trim()) ?? 30;
                          final phone = phoneCtrl.text.trim();
                          final house = houseCtrl.text.trim().isEmpty
                              ? 'New'
                              : houseCtrl.text.trim();
                          String createdId =
                              'VOT-${DateTime.now().millisecondsSinceEpoch}';
                          try {
                            final res = await PortalRepositoryRegistry
                                .instance.voters
                                .createVoter({
                              'name': name,
                              'marathiName': marathiCtrl.text.trim().isNotEmpty
                                  ? marathiCtrl.text.trim()
                                  : name,
                              'epicId': epic,
                              'boothNumber': int.tryParse(booth) ?? 101,
                              'phone': phone,
                              'houseNo': house,
                              'age': age,
                              'gender': gender,
                            });
                            if (res.data is Map &&
                                (res.data as Map)['id'] != null) {
                              createdId = (res.data as Map)['id'].toString();
                            }
                          } catch (_) {}

                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          onCreated(
                            VoterItem(
                              id: createdId,
                              name: name,
                              marathiName: marathiCtrl.text.trim().isNotEmpty
                                  ? marathiCtrl.text.trim()
                                  : name,
                              epicId: epic,
                              age: age,
                              gender: gender == 'FEMALE' ? 'F' : 'M',
                              houseNo: house,
                              boothNo: booth,
                              phone: phone,
                            ),
                          );
                        },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: c.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: Text(
                    isSaving ? 'Submitting...' : 'Save New Voter Profile',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static Future<void> showUpdateRequestModal({
    required BuildContext context,
    required AppThemeColors c,
    required VoterItem voter,
  }) async {
    String fieldName = 'Mobile Number';
    final newValueCtrl = TextEditingController(text: voter.phone);
    final reasonCtrl = TextEditingController();
    bool isSending = false;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            18,
            18,
            MediaQuery.of(context).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Propose Roll Correction • ${voter.name}',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.bold,
                  color: c.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                value: fieldName,
                dropdownColor: c.cardBg,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Field to Correct'),
                items: const [
                  DropdownMenuItem(
                      value: 'Mobile Number', child: Text('Mobile Number')),
                  DropdownMenuItem(
                      value: 'House / Address', child: Text('House / Address')),
                  DropdownMenuItem(
                      value: 'Shifted / Deceased',
                      child: Text('Shifted / Deceased')),
                  DropdownMenuItem(
                      value: 'Voter Name / Spelling',
                      child: Text('Voter Name / Spelling')),
                ],
                onChanged: (v) {
                  if (v != null) setModalState(() => fieldName = v);
                },
              ),
              const SizedBox(height: 10),
              TextField(
                controller: newValueCtrl,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: const InputDecoration(labelText: 'Corrected Value *'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: reasonCtrl,
                maxLines: 2,
                style: TextStyle(color: c.textPrimary, fontSize: 13),
                decoration: const InputDecoration(
                    labelText: 'Ground Verification Reason *'),
              ),
              const SizedBox(height: 14),
              ElevatedButton.icon(
                onPressed: isSending
                    ? null
                    : () async {
                        if (newValueCtrl.text.trim().isEmpty) return;
                        setModalState(() => isSending = true);
                        final payload = {
                          'voterId': voter.id,
                          'fieldName': fieldName,
                          'oldValue': fieldName == 'Mobile Number'
                              ? voter.phone
                              : voter.houseNo,
                          'newValue': newValueCtrl.text.trim(),
                          'reason': reasonCtrl.text.trim().isEmpty
                              ? 'Verified at doorstep'
                              : reasonCtrl.text.trim(),
                        };
                        bool queuedOffline = false;
                        try {
                          await PortalRepositoryRegistry.instance.workforce
                              .proposeCorrection(payload);
                        } catch (_) {
                          queuedOffline = true;
                          await OfflineSyncQueue.instance
                              .enqueue('CORRECTION', payload);
                        }
                        if (!ctx.mounted) return;
                        Navigator.pop(ctx);
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            backgroundColor:
                                queuedOffline ? c.amber : c.green,
                            content: Text(
                              queuedOffline
                                  ? 'Saved correction offline — will sync when online.'
                                  : 'Update request submitted for Candidate review!',
                            ),
                          ),
                        );
                      },
                icon: const Icon(Icons.edit_note_rounded, size: 18),
                label: Text(
                  isSending ? 'Submitting...' : 'Submit Correction Request',
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: c.primary,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
