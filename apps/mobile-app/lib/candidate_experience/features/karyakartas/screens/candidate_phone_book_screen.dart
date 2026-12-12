import 'package:flutter/material.dart';
import '../../../../shared/design_system/portal_tokens.dart';
import '../../../../shared/portal_modules/phone_book_module.dart';
import '../../../core/theme/candidate_theme.dart';
import '../data/karyakarta_mock_data.dart';

class CandidatePhoneBookScreen extends StatelessWidget {
  final CandidateColors c;
  final bool isDark;

  const CandidatePhoneBookScreen({
    super.key,
    required this.c,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    final candidateContacts = KaryakartaMockData.phoneBookContacts.map(
      (item) => SharedPhoneBookContact(
        id: item.id,
        name: item.name,
        phone: item.phone,
        subtitle: '${item.designation} • ${item.location}',
        category: item.category,
        ownerRole: 'CANDIDATE',
        syncedFrom: 'Candidate Directory',
        isMappedToVoter: item.category != 'Legal & Admin' &&
            item.category != 'Government BLO',
        boothNumber: item.location.contains('Shaniwar') ? '101' : '102',
      ),
    );

    const syncedKaryakartaContacts = [
      SharedPhoneBookContact(
        id: 'KAR-SYNC-01',
        name: 'Rajesh Vithal Patil',
        phone: '+91 98221 11221',
        subtitle: 'Voter Roll • H.No 142 (Kutumb Head)',
        category: 'Voter Directory',
        ownerRole: 'KARYAKARTA',
        syncedFrom: 'Karyakarta Sync',
        isMappedToVoter: true,
        boothNumber: '101',
      ),
      SharedPhoneBookContact(
        id: 'KAR-SYNC-02',
        name: 'Mahesh Deshmukh (Field Duplicate)',
        phone: '+91 98220 11223',
        subtitle: 'Booth Coordination Desk • Field Sync',
        category: 'Unmapped',
        ownerRole: 'KARYAKARTA',
        syncedFrom: 'Karyakarta Sync',
        isMappedToVoter: false,
        boothNumber: '101',
      ),
    ];

    return SharedPhoneBookView(
      tokens: PortalTokens.candidate(isDark),
      isCandidateMode: true,
      title: 'Candidate Phone Book (Synced)',
      initialContacts: [
        ...candidateContacts,
        ...syncedKaryakartaContacts,
      ],
    );
  }
}
