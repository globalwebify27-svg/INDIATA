import 'package:flutter/material.dart';
import '../../candidate_experience/features/auth/screens/forgot_password_screen.dart';
import '../api/portal_api_client.dart';
import '../api/repositories/portal_repositories.dart';
import 'karyakarta_register_screen.dart';
import 'unified_session_controller.dart';

class UnifiedLoginScreen extends StatefulWidget {
  final bool isDark;
  final VoidCallback onToggleTheme;

  const UnifiedLoginScreen({
    super.key,
    required this.isDark,
    required this.onToggleTheme,
  });

  @override
  State<UnifiedLoginScreen> createState() => _UnifiedLoginScreenState();
}

class _UnifiedLoginScreenState extends State<UnifiedLoginScreen> {
  int _selectedTab = 0; // 0 = Candidate, 1 = Karyakarta

  // Candidate fields
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _obscurePassword = true;

  // Karyakarta fields
  final _activationKeyCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  String _keyType = 'AUTO';

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    _activationKeyCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitCandidate() async {
    final identifier = _identifierCtrl.text.trim();
    final password = _passwordCtrl.text;
    if (identifier.isEmpty || password.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter email/phone and password.')),
      );
      return;
    }
    await UnifiedSessionController.instance.loginCandidate(
      identifier: identifier,
      password: password,
    );
  }

  Future<void> _submitKaryakarta() async {
    final key = _activationKeyCtrl.text.trim().toUpperCase();
    final phone = _phoneCtrl.text.trim();
    if (key.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter your 6-character activation key.')),
      );
      return;
    }
    await UnifiedSessionController.instance.activateKaryakarta(
      activationKey: key,
      keyType: _keyType,
      phone: phone.isEmpty ? null : phone,
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.isDark;
    final bg = isDark ? const Color(0xFF0B1120) : const Color(0xFFF8FAFC);
    final cardBg = isDark ? const Color(0xFF151E2D) : Colors.white;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textMuted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final border = isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    const primaryBlue = Color(0xFF2087FE);

    return AnimatedBuilder(
      animation: UnifiedSessionController.instance,
      builder: (context, _) {
        final ctrl = UnifiedSessionController.instance;
        return Scaffold(
          backgroundColor: bg,
          body: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 440),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: primaryBlue,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: const Icon(Icons.how_to_vote_rounded,
                                    color: Colors.white),
                              ),
                              const SizedBox(width: 12),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'INDIATA',
                                    style: TextStyle(
                                      color: textPrimary,
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800,
                                      letterSpacing: 0.5,
                                    ),
                                  ),
                                  Text(
                                    'Unified Election Platform',
                                    style: TextStyle(
                                      color: textMuted,
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                          IconButton(
                            onPressed: widget.onToggleTheme,
                            icon: Icon(
                              isDark
                                  ? Icons.light_mode_rounded
                                  : Icons.dark_mode_rounded,
                              color: textMuted,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 24),
                      Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: border),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            // Role Tab Switcher
                            Container(
                              padding: const EdgeInsets.all(4),
                              decoration: BoxDecoration(
                                color: isDark
                                    ? const Color(0xFF0F172A)
                                    : const Color(0xFFF1F5F9),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                children: [
                                  _buildTabButton(
                                    label: 'Candidate Sign In',
                                    selected: _selectedTab == 0,
                                    onTap: () {
                                      ctrl.clearError();
                                      setState(() => _selectedTab = 0);
                                    },
                                    primaryBlue: primaryBlue,
                                    textMuted: textMuted,
                                  ),
                                  _buildTabButton(
                                    label: 'Karyakarta Key',
                                    selected: _selectedTab == 1,
                                    onTap: () {
                                      ctrl.clearError();
                                      setState(() => _selectedTab = 1);
                                    },
                                    primaryBlue: primaryBlue,
                                    textMuted: textMuted,
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 20),

                            if (ctrl.errorMessage != null) ...[
                              Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color: Colors.red.withOpacity(0.1),
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(
                                      color: Colors.red.withOpacity(0.35)),
                                ),
                                child: Text(
                                  ctrl.errorMessage!,
                                  style: const TextStyle(
                                    color: Colors.redAccent,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 16),
                            ],

                            if (_selectedTab == 0) ...[
                              TextField(
                                controller: _identifierCtrl,
                                style: TextStyle(color: textPrimary),
                                decoration: InputDecoration(
                                  labelText: 'Email or Mobile Number',
                                  labelStyle: TextStyle(color: textMuted),
                                  prefixIcon: Icon(Icons.person_outline,
                                      color: textMuted),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 14),
                              TextField(
                                controller: _passwordCtrl,
                                obscureText: _obscurePassword,
                                style: TextStyle(color: textPrimary),
                                decoration: InputDecoration(
                                  labelText: 'Password',
                                  labelStyle: TextStyle(color: textMuted),
                                  prefixIcon: Icon(Icons.lock_outline,
                                      color: textMuted),
                                  suffixIcon: IconButton(
                                    onPressed: () => setState(() =>
                                        _obscurePassword = !_obscurePassword),
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_off_outlined
                                          : Icons.visibility_outlined,
                                      color: textMuted,
                                    ),
                                  ),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 8),
                              Align(
                                alignment: Alignment.centerRight,
                                child: TextButton(
                                  onPressed: () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => ForgotPasswordScreen(
                                          isDark: isDark,
                                        ),
                                      ),
                                    );
                                  },
                                  child: const Text('Forgot Password?'),
                                ),
                              ),
                              const SizedBox(height: 8),
                              ElevatedButton(
                                onPressed:
                                    ctrl.isLoading ? null : _submitCandidate,
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: primaryBlue,
                                  foregroundColor: Colors.white,
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 15),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: ctrl.isLoading
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Text(
                                        'Sign In to War Room',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                              ),
                            ] else ...[
                              DropdownButtonFormField<String>(
                                value: _keyType,
                                dropdownColor: cardBg,
                                style: TextStyle(color: textPrimary),
                                decoration: InputDecoration(
                                  labelText: 'Activation Key Type',
                                  labelStyle: TextStyle(color: textMuted),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                items: const [
                                  DropdownMenuItem(
                                    value: 'AUTO',
                                    child: Text('Auto Detect'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'UNIQUE',
                                    child: Text('Unique Organization Key'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'REACTIVATION',
                                    child: Text('Reactivation Key'),
                                  ),
                                ],
                                onChanged: (val) {
                                  if (val != null) {
                                    setState(() => _keyType = val);
                                  }
                                },
                              ),
                              const SizedBox(height: 14),
                              TextField(
                                controller: _activationKeyCtrl,
                                textCapitalization:
                                    TextCapitalization.characters,
                                style: TextStyle(
                                  color: textPrimary,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 1.5,
                                ),
                                decoration: InputDecoration(
                                  labelText: '6-Character Activation Key',
                                  hintText: 'e.g. KAS101',
                                  labelStyle: TextStyle(color: textMuted),
                                  prefixIcon: Icon(Icons.vpn_key_outlined,
                                      color: textMuted),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 14),
                              TextField(
                                controller: _phoneCtrl,
                                keyboardType: TextInputType.phone,
                                style: TextStyle(color: textPrimary),
                                decoration: InputDecoration(
                                  labelText: 'Registered Phone Number',
                                  hintText: '+91 98XXXXXXXX',
                                  labelStyle: TextStyle(color: textMuted),
                                  prefixIcon: Icon(Icons.phone_outlined,
                                      color: textMuted),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 18),
                              ElevatedButton(
                                onPressed:
                                    ctrl.isLoading ? null : _submitKaryakarta,
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: primaryBlue,
                                  foregroundColor: Colors.white,
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 15),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: ctrl.isLoading
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: Colors.white,
                                        ),
                                      )
                                    : const Text(
                                        'Activate Field Portal',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                              ),
                              const SizedBox(height: 8),
                              TextButton(
                                onPressed: () {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => KaryakartaRegisterScreen(
                                        isDark: isDark,
                                      ),
                                    ),
                                  );
                                },
                                child: const Text(
                                  'New Karyakarta? Request Enrollment',
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                      Center(
                        child: TextButton.icon(
                          onPressed: _openServerConfigDialog,
                          icon: Icon(Icons.cloud_done_outlined,
                              size: 15, color: textMuted),
                          label: Text(
                            'Server: ${PortalRepositoryRegistry.instance.client.config.baseUrl}',
                            style: TextStyle(color: textMuted, fontSize: 11),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  void _openServerConfigDialog() {
    final urlCtrl = TextEditingController(
      text: PortalRepositoryRegistry.instance.client.config.baseUrl,
    );
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Backend Server URL'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: urlCtrl,
              decoration: const InputDecoration(
                labelText: 'API Base URL',
                hintText: 'https://indiata.onrender.com/api/v1',
              ),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              children: [
                ActionChip(
                  label: const Text('Render Live'),
                  onPressed: () =>
                      urlCtrl.text = 'https://indiata.onrender.com/api/v1',
                ),
                ActionChip(
                  label: const Text('Emulator'),
                  onPressed: () => urlCtrl.text = 'http://10.0.2.2:4000/api/v1',
                ),
                ActionChip(
                  label: const Text('Localhost'),
                  onPressed: () => urlCtrl.text = 'http://localhost:4000/api/v1',
                ),
              ],
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              final next = PortalApiConfig.normalizeBaseUrl(urlCtrl.text);
              PortalRepositoryRegistry.instance.configure(
                baseUrl: next,
                liveApiEnabled: true,
              );
              UnifiedSessionController.instance.clearError();
              setState(() {});
              Navigator.pop(ctx);
            },
            child: const Text('Apply'),
          ),
        ],
      ),
    );
  }

  Widget _buildTabButton({
    required String label,
    required bool selected,
    required VoidCallback onTap,
    required Color primaryBlue,
    required Color textMuted,
  }) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 11),
          decoration: BoxDecoration(
            color: selected ? primaryBlue : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              color: selected ? Colors.white : textMuted,
              fontSize: 13,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }
}
