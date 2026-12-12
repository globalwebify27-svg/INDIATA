import 'package:flutter/material.dart';
import '../design_system/portal_tokens.dart';

/// Shared lightweight projection of a household member for Candidate & Karyakarta Voter profiles.
class SharedFamilyMemberSummary {
  final String id;
  final String name;
  final String relation;
  final int age;
  final String epic;
  final String sentimentCode;
  final bool isKutumbPramukh;

  const SharedFamilyMemberSummary({
    required this.id,
    required this.name,
    required this.relation,
    required this.age,
    required this.epic,
    required this.sentimentCode,
    this.isKutumbPramukh = false,
  });
}

/// Shared 5-Point Sentiment Badge matching Web `@rajtantra/common-types` (`VoterClassification`).
class SentimentBadge extends StatelessWidget {
  final String classificationCode;
  final bool isDark;
  final double fontSize;
  final bool compact;

  const SentimentBadge({
    super.key,
    required this.classificationCode,
    required this.isDark,
    this.fontSize = 10,
    this.compact = false,
  });

  @override
  Widget build(BuildContext context) {
    final token = PortalSentimentTokens.forCode(classificationCode, isDark: isDark);
    return Container(
      padding: EdgeInsets.symmetric(horizontal: compact ? 7 : 9, vertical: compact ? 3 : 4),
      decoration: BoxDecoration(
        color: token.bg,
        borderRadius: BorderRadius.circular(PortalRadius.chip),
        border: Border.all(color: token.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: token.fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 5),
          Text(
            token.label,
            style: TextStyle(
              fontSize: fontSize,
              fontWeight: FontWeight.w700,
              color: token.fg,
            ),
          ),
        ],
      ),
    );
  }
}

/// Shared 5-Point Sentiment Picker shared across Candidate Mobile and Karyakarta Mobile.
class SentimentPickerCard extends StatelessWidget {
  final String currentCode;
  final PortalTokens tokens;
  final ValueChanged<String> onSelect;
  final String? helperText;

  static const List<String> _orderedCodes = [
    'STRONG_SUPPORTER',
    'LEANING_SUPPORTER',
    'NEUTRAL',
    'LEANING_OPPOSITION',
    'STRONG_OPPOSITION',
  ];

  const SentimentPickerCard({
    super.key,
    required this.currentCode,
    required this.tokens,
    required this.onSelect,
    this.helperText,
  });

  @override
  Widget build(BuildContext context) {
    final activeCode = PortalSentimentTokens.normalizeCode(currentCode);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.cardBg,
        borderRadius: BorderRadius.circular(PortalRadius.card),
        border: Border.all(color: tokens.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'POLITICAL SENTIMENT (5-POINT STANDARD)',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.0,
                  color: tokens.textSecondary,
                ),
              ),
              Icon(Icons.touch_app_rounded, size: 14, color: tokens.primary),
            ],
          ),
          if (helperText != null) ...[
            const SizedBox(height: 4),
            Text(
              helperText!,
              style: TextStyle(fontSize: 11, color: tokens.textSecondary),
            ),
          ],
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: _orderedCodes.map((code) {
              final st = PortalSentimentTokens.forCode(code, isDark: tokens.isDark);
              final selected = activeCode == code;
              return InkWell(
                onTap: () => onSelect(code),
                borderRadius: BorderRadius.circular(PortalRadius.chip),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                  decoration: BoxDecoration(
                    color: selected ? st.fg : st.bg,
                    borderRadius: BorderRadius.circular(PortalRadius.chip),
                    border: Border.all(
                      color: selected ? st.fg : st.border,
                      width: selected ? 1.6 : 1,
                    ),
                  ),
                  child: Text(
                    st.label,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: selected ? Colors.white : st.fg,
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }
}

/// Shared Kutumb Pramukh (Family Head) & Household Hierarchy card matching Web `VoterProfileDetailView`.
class KutumbPramukhSection extends StatelessWidget {
  final PortalTokens tokens;
  final String familyId;
  final String currentSentimentCode;
  final bool isKutumbPramukh;
  final String kutumbPramukhSource; // 'AUTO' | 'MANUAL'
  final bool kutumbPramukhLocked;
  final List<SharedFamilyMemberSummary> members;
  final ValueChanged<bool> onToggleKutumbPramukh;
  final VoidCallback? onToggleManualLock;
  final VoidCallback? onApplyFamilySentiment;

  const KutumbPramukhSection({
    super.key,
    required this.tokens,
    required this.familyId,
    required this.currentSentimentCode,
    required this.isKutumbPramukh,
    required this.kutumbPramukhSource,
    required this.kutumbPramukhLocked,
    required this.members,
    required this.onToggleKutumbPramukh,
    this.onToggleManualLock,
    this.onApplyFamilySentiment,
  });

  @override
  Widget build(BuildContext context) {
    final sentimentToken =
        PortalSentimentTokens.forCode(currentSentimentCode, isDark: tokens.isDark);
    final sourceIsManual = kutumbPramukhSource.toUpperCase() == 'MANUAL';

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.cardBg,
        borderRadius: BorderRadius.circular(PortalRadius.card),
        border: Border.all(
          color: isKutumbPramukh
              ? const Color(0xFFF59E0B).withOpacity(0.55)
              : tokens.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(7),
                decoration: BoxDecoration(
                  color: const Color(0xFFF59E0B).withOpacity(0.14),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(
                  Icons.family_restroom_rounded,
                  size: 18,
                  color: Color(0xFFF59E0B),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Kutumb Pramukh & Household',
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: tokens.textPrimary,
                      ),
                    ),
                    Text(
                      'Family Group: $familyId • ${members.length} linked',
                      style: TextStyle(fontSize: 10.5, color: tokens.textSecondary),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                decoration: BoxDecoration(
                  color: sourceIsManual
                      ? tokens.primary.withOpacity(0.14)
                      : tokens.secondary.withOpacity(0.14),
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(
                    color: sourceIsManual ? tokens.primary : tokens.secondary,
                    width: 0.8,
                  ),
                ),
                child: Text(
                  sourceIsManual ? 'MANUAL' : 'AUTO',
                  style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w900,
                    color: sourceIsManual ? tokens.primary : tokens.secondary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Kutumb Pramukh Switch + Lock Indicator
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: tokens.surfaceElevated,
              borderRadius: BorderRadius.circular(PortalRadius.control),
              border: Border.all(color: tokens.border),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Mark as Household Head (Kutumb Pramukh)',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: tokens.textPrimary,
                            ),
                          ),
                          Text(
                            isKutumbPramukh
                                ? 'Primary household influencer & contact lead'
                                : 'Check to manually designate as Household Head',
                            style: TextStyle(fontSize: 10, color: tokens.textSecondary),
                          ),
                        ],
                      ),
                    ),
                    Checkbox(
                      value: isKutumbPramukh,
                      activeColor: tokens.primary,
                      onChanged: kutumbPramukhLocked && onToggleManualLock == null
                          ? null
                          : (val) => onToggleKutumbPramukh(val ?? false),
                    ),
                  ],
                ),
                const Divider(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Icon(
                          kutumbPramukhLocked
                              ? Icons.lock_rounded
                              : Icons.lock_open_rounded,
                          size: 14,
                          color: kutumbPramukhLocked
                              ? const Color(0xFFF59E0B)
                              : tokens.textSecondary,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          kutumbPramukhLocked
                              ? 'Manual Override Locked (Protected from auto-sync)'
                              : 'Auto-identification unlocked',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: kutumbPramukhLocked
                                ? const Color(0xFFF59E0B)
                                : tokens.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    if (onToggleManualLock != null)
                      InkWell(
                        onTap: onToggleManualLock,
                        child: Text(
                          kutumbPramukhLocked ? 'Unlock' : 'Lock',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.bold,
                            color: tokens.primary,
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          if (members.isEmpty)
            Text(
              'Single household record detected.',
              style: TextStyle(fontSize: 11, color: tokens.textSecondary),
            )
          else ...[
            ...members.map((m) {
              final mt = PortalSentimentTokens.forCode(
                m.sentimentCode,
                isDark: tokens.isDark,
              );
              return Container(
                margin: const EdgeInsets.only(bottom: 6),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: tokens.scaffoldBg,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: m.isKutumbPramukh
                        ? const Color(0xFFF59E0B).withOpacity(0.5)
                        : tokens.border,
                  ),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(color: mt.fg, shape: BoxShape.circle),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            m.name,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                              color: tokens.textPrimary,
                            ),
                          ),
                          Text(
                            '${m.relation} • ${m.age} Yrs • ${m.epic}',
                            style: TextStyle(fontSize: 10, color: tokens.textSecondary),
                          ),
                        ],
                      ),
                    ),
                    if (m.isKutumbPramukh)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF59E0B).withOpacity(0.15),
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(
                            color: const Color(0xFFF59E0B).withOpacity(0.45),
                          ),
                        ),
                        child: const Text(
                          'KUTUMB HEAD',
                          style: TextStyle(
                            fontSize: 8.5,
                            fontWeight: FontWeight.w900,
                            color: Color(0xFFD97706),
                          ),
                        ),
                      ),
                  ],
                ),
              );
            }),
            if (onApplyFamilySentiment != null) ...[
              const SizedBox(height: 6),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed: onApplyFamilySentiment,
                  icon: Icon(Icons.groups_rounded, size: 15, color: sentimentToken.fg),
                  label: Text(
                    'Apply "${sentimentToken.label}" to Whole Family',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: sentimentToken.fg,
                    ),
                  ),
                  style: OutlinedButton.styleFrom(
                    side: BorderSide(color: sentimentToken.border),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

/// Shared Standardized Issue Category selector matching Web's 5 approved categories.
class StandardizedIssueCategoryField extends StatelessWidget {
  final String value;
  final PortalTokens tokens;
  final ValueChanged<String> onChanged;

  const StandardizedIssueCategoryField({
    super.key,
    required this.value,
    required this.tokens,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final safeValue = PortalIssueStandards.categories.contains(value)
        ? value
        : PortalIssueStandards.categories.first;
    return DropdownButtonFormField<String>(
      value: safeValue,
      dropdownColor: tokens.cardBg,
      style: TextStyle(color: tokens.textPrimary, fontSize: 12.5),
      decoration: InputDecoration(
        labelText: 'Standardized Issue Category',
        labelStyle: TextStyle(color: tokens.textSecondary, fontSize: 11),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PortalRadius.control),
        ),
      ),
      items: PortalIssueStandards.categories
          .map((cat) => DropdownMenuItem(value: cat, child: Text(cat)))
          .toList(),
      onChanged: (val) {
        if (val != null) onChanged(val);
      },
    );
  }
}
