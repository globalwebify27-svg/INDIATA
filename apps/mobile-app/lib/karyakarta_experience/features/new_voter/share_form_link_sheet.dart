import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../../shared/design_system/portal_tokens.dart';

class KaryakartaShareLinkData {
  final String code;
  final String shareUrl;
  final String constituencyName;
  final String organizationName;

  const KaryakartaShareLinkData({
    required this.code,
    required this.shareUrl,
    required this.constituencyName,
    required this.organizationName,
  });
}

class KaryakartaShareLinkHelper {
  static const String _defaultWebOrigin = String.fromEnvironment(
    'RAJTANTRA_WEB_URL',
    defaultValue: 'https://voters.campaign.in',
  );

  static String buildShareUrl(String code) {
    final origin = _defaultWebOrigin.endsWith('/')
        ? _defaultWebOrigin.substring(0, _defaultWebOrigin.length - 1)
        : _defaultWebOrigin;
    return '$origin/voter-registration/$code';
  }

  static KaryakartaShareLinkData buildFallback({
    required String cadreName,
    required String constituencyName,
    String organizationName = 'Campaign Form 6 Desk',
  }) {
    final clean = cadreName
        .replaceAll(RegExp(r'[^a-zA-Z0-9]'), '')
        .toLowerCase();
    final handle = clean.isNotEmpty
        ? clean.substring(0, clean.length > 12 ? 12 : clean.length)
        : 'cadre';
    final code = '$handle-field';
    return KaryakartaShareLinkData(
      code: code,
      shareUrl: buildShareUrl(code),
      constituencyName: constituencyName,
      organizationName: organizationName,
    );
  }

  static Future<KaryakartaShareLinkData> fetchOrFallback({
    required String cadreName,
    required String constituencyName,
  }) async {
    final fallback = buildFallback(
      cadreName: cadreName,
      constituencyName: constituencyName,
    );

    if (!PortalRepositoryRegistry.instance.client.hasSession) {
      return fallback;
    }

    try {
      final res =
          await PortalRepositoryRegistry.instance.operations.fetchForm6ShareLink();
      if (res.data is Map) {
        final map = Map<String, dynamic>.from(res.data as Map);
        final code = (map['code'] ?? '').toString().trim();
        if (code.isNotEmpty) {
          return KaryakartaShareLinkData(
            code: code,
            shareUrl: buildShareUrl(code),
            constituencyName:
                (map['constituencyName'] ?? constituencyName).toString(),
            organizationName:
                (map['organizationName'] ?? fallback.organizationName).toString(),
          );
        }
      }
    } catch (_) {
      // Fallback keeps sharing functional offline or during QA preview
    }

    return fallback;
  }

  static String buildInvitationText(KaryakartaShareLinkData data) {
    return 'Namaste! Please complete your New Voter Registration (Form 6) for '
        '${data.constituencyName} using this official link:\n\n${data.shareUrl}';
  }

  static Future<void> copyLink(
    BuildContext context,
    KaryakartaShareLinkData data,
  ) async {
    await Clipboard.setData(ClipboardData(text: data.shareUrl));
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Link copied!'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  static Future<void> shareViaWhatsApp(
    BuildContext context,
    KaryakartaShareLinkData data,
  ) async {
    final msg = Uri.encodeComponent(buildInvitationText(data));
    final uri = Uri.parse('https://wa.me/?text=$msg');
    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched) {
      await Share.share(buildInvitationText(data));
    }
  }

  static Future<void> shareViaSms(
    BuildContext context,
    KaryakartaShareLinkData data,
  ) async {
    final body = Uri.encodeComponent(buildInvitationText(data));
    final uri = Uri.parse('sms:?body=$body');
    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched) {
      await Share.share(buildInvitationText(data));
    }
  }
}

Future<void> showRegistrationQrFullScreen(
  BuildContext context, {
  required PortalTokens tokens,
  required KaryakartaShareLinkData linkData,
}) async {
  await Navigator.of(context).push(
    MaterialPageRoute<void>(
      fullscreenDialog: true,
      builder: (_) => _FullScreenQrPage(tokens: tokens, linkData: linkData),
    ),
  );
}

class _FullScreenQrPage extends StatelessWidget {
  final PortalTokens tokens;
  final KaryakartaShareLinkData linkData;

  const _FullScreenQrPage({
    required this.tokens,
    required this.linkData,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: tokens.scaffoldBg,
      appBar: AppBar(
        backgroundColor: tokens.appBarBg,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.close_rounded, color: tokens.textPrimary),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: Text(
          'Scan to Fill Form 6',
          style: TextStyle(
            color: tokens.textPrimary,
            fontSize: 16,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  linkData.constituencyName,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: tokens.textPrimary,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Ask the citizen to scan this QR code with their phone camera to open Form 6.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12,
                    color: tokens.textSecondary,
                  ),
                ),
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: tokens.border),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withOpacity(0.08),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: QrImageView(
                    data: linkData.shareUrl,
                    version: QrVersions.auto,
                    size: 250,
                    backgroundColor: Colors.white,
                    eyeStyle: const QrEyeStyle(
                      eyeShape: QrEyeShape.square,
                      color: Color(0xFF0F172A),
                    ),
                    dataModuleStyle: const QrDataModuleStyle(
                      dataModuleShape: QrDataModuleShape.square,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Container(
                  width: double.infinity,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: tokens.cardBg,
                    borderRadius: BorderRadius.circular(PortalRadius.control),
                    border: Border.all(color: tokens.border),
                  ),
                  child: Text(
                    linkData.shareUrl,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 11,
                      color: tokens.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () =>
                            KaryakartaShareLinkHelper.copyLink(context, linkData),
                        icon: const Icon(Icons.copy_rounded, size: 18),
                        label: const Text('Copy Link'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: () =>
                            KaryakartaShareLinkHelper.shareViaWhatsApp(
                          context,
                          linkData,
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF10B981),
                          foregroundColor: Colors.white,
                        ),
                        icon: const Icon(Icons.chat_rounded, size: 18),
                        label: const Text('WhatsApp'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

Future<void> showShareFormLinkSheet(
  BuildContext context, {
  required PortalTokens tokens,
  required KaryakartaShareLinkData linkData,
}) async {
  await showModalBottomSheet<void>(
    context: context,
    backgroundColor: tokens.cardBg,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetCtx) {
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: tokens.border,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                'Share Form Link',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: tokens.textPrimary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Send your unique Form 6 link so citizens can register directly from their phone.',
                style: TextStyle(fontSize: 12, color: tokens.textSecondary),
              ),
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: tokens.surfaceElevated,
                  borderRadius: BorderRadius.circular(PortalRadius.control),
                  border: Border.all(color: tokens.border),
                ),
                child: Text(
                  linkData.shareUrl,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 11.5,
                    color: tokens.textPrimary,
                  ),
                ),
              ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _ShareActionTile(
                    icon: Icons.chat_rounded,
                    label: 'WhatsApp',
                    color: const Color(0xFF10B981),
                    tokens: tokens,
                    onTap: () {
                      Navigator.of(sheetCtx).pop();
                      KaryakartaShareLinkHelper.shareViaWhatsApp(
                        context,
                        linkData,
                      );
                    },
                  ),
                  _ShareActionTile(
                    icon: Icons.sms_rounded,
                    label: 'SMS',
                    color: tokens.primary,
                    tokens: tokens,
                    onTap: () {
                      Navigator.of(sheetCtx).pop();
                      KaryakartaShareLinkHelper.shareViaSms(context, linkData);
                    },
                  ),
                  _ShareActionTile(
                    icon: Icons.copy_rounded,
                    label: 'Copy Link',
                    color: tokens.purple,
                    tokens: tokens,
                    onTap: () {
                      Navigator.of(sheetCtx).pop();
                      KaryakartaShareLinkHelper.copyLink(context, linkData);
                    },
                  ),
                  _ShareActionTile(
                    icon: Icons.qr_code_2_rounded,
                    label: 'Show QR Code',
                    color: const Color(0xFFF59E0B),
                    tokens: tokens,
                    onTap: () {
                      Navigator.of(sheetCtx).pop();
                      showRegistrationQrFullScreen(
                        context,
                        tokens: tokens,
                        linkData: linkData,
                      );
                    },
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _ShareActionTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final PortalTokens tokens;
  final VoidCallback onTap;

  const _ShareActionTile({
    required this.icon,
    required this.label,
    required this.color,
    required this.tokens,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: color.withOpacity(0.14),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: color.withOpacity(0.35)),
                ),
                child: Icon(icon, color: color, size: 22),
              ),
              const SizedBox(height: 6),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: tokens.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ShareFormLinkStickyCard extends StatelessWidget {
  final PortalTokens tokens;
  final KaryakartaShareLinkData linkData;
  final bool isLoading;
  final VoidCallback onOpenShareSheet;

  const ShareFormLinkStickyCard({
    super.key,
    required this.tokens,
    required this.linkData,
    required this.isLoading,
    required this.onOpenShareSheet,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.cardBg,
        borderRadius: BorderRadius.circular(PortalRadius.card),
        border: Border.all(color: tokens.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(tokens.isDark ? 0.25 : 0.05),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: tokens.primary.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(Icons.link_rounded, color: tokens.primary, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Share Registration Link',
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: tokens.textPrimary,
                      ),
                    ),
                    Text(
                      isLoading
                          ? 'Loading your trackable link...'
                          : linkData.shareUrl,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 10.5,
                        color: tokens.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              ElevatedButton.icon(
                onPressed: onOpenShareSheet,
                style: ElevatedButton.styleFrom(
                  backgroundColor: tokens.primary,
                  foregroundColor: Colors.white,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
                icon: const Icon(Icons.share_rounded, size: 15),
                label: const Text(
                  'Share Form Link',
                  style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _QuickChipButton(
                  icon: Icons.chat_rounded,
                  label: 'WhatsApp',
                  bgColor: const Color(0xFF10B981),
                  fgColor: Colors.white,
                  onTap: () => KaryakartaShareLinkHelper.shareViaWhatsApp(
                    context,
                    linkData,
                  ),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _QuickChipButton(
                  icon: Icons.copy_rounded,
                  label: 'Copy Link',
                  bgColor: tokens.primary,
                  fgColor: Colors.white,
                  onTap: () =>
                      KaryakartaShareLinkHelper.copyLink(context, linkData),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _QuickChipButton(
                  icon: Icons.qr_code_2_rounded,
                  label: 'QR Code',
                  bgColor: tokens.surfaceElevated,
                  fgColor: tokens.textPrimary,
                  borderColor: tokens.border,
                  onTap: () => showRegistrationQrFullScreen(
                    context,
                    tokens: tokens,
                    linkData: linkData,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _QuickChipButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color bgColor;
  final Color fgColor;
  final Color? borderColor;
  final VoidCallback onTap;

  const _QuickChipButton({
    required this.icon,
    required this.label,
    required this.bgColor,
    required this.fgColor,
    this.borderColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(10),
          border: borderColor != null ? Border.all(color: borderColor!) : null,
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 14, color: fgColor),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: fgColor,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
