import 'package:flutter/material.dart';
import '../../../../shared/api/portal_api_client.dart';
import '../../../../shared/api/repositories/portal_repositories.dart';
import '../../../core/theme/candidate_theme.dart';

class ForgotPasswordScreen extends StatefulWidget {
  final bool? isDark;

  const ForgotPasswordScreen({super.key, this.isDark});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _identifierCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  final _newPasswordCtrl = TextEditingController();
  bool _otpSent = false;
  bool _resetDone = false;
  bool _isLoading = false;

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _otpCtrl.dispose();
    _newPasswordCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendOtp() async {
    final id = _identifierCtrl.text.trim();
    if (id.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Please enter your registered email or mobile.')),
      );
      return;
    }
    setState(() => _isLoading = true);
    try {
      await PortalRepositoryRegistry.instance.auth
          .forgotPassword(identifier: id);
      if (!mounted) return;
      setState(() => _otpSent = true);
    } on PortalApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e.message)));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unable to send OTP. Check network.')),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _resetPassword() async {
    final otp = _otpCtrl.text.trim();
    final pass = _newPasswordCtrl.text;
    if (otp.isEmpty || pass.length < 6) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Enter OTP and a password (min 6 characters).')),
      );
      return;
    }
    setState(() => _isLoading = true);
    try {
      await PortalRepositoryRegistry.instance.auth.resetPassword(
        identifier: _identifierCtrl.text.trim(),
        otp: otp,
        newPassword: pass,
      );
      if (!mounted) return;
      setState(() => _resetDone = true);
    } on PortalApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e.message)));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unable to reset password.')),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark =
        widget.isDark ?? (Theme.of(context).brightness == Brightness.dark);
    final c = CandidateColors(isDark);

    return Scaffold(
      backgroundColor: c.scaffoldBg,
      appBar: AppBar(
        backgroundColor: c.appBarBg,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.arrow_back_rounded, color: c.textPrimary),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          'Reset Password',
          style: TextStyle(
              color: c.textPrimary, fontSize: 16, fontWeight: FontWeight.w700),
        ),
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: c.cardBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: c.borderColor),
              ),
              child: _resetDone
                  ? Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.check_circle_rounded,
                            color: Colors.green, size: 48),
                        const SizedBox(height: 12),
                        Text(
                          'Password Updated',
                          style: TextStyle(
                            color: c.textPrimary,
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'You can now sign in with your new password.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: c.textSecondary, fontSize: 13),
                        ),
                        const SizedBox(height: 18),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: () => Navigator.pop(context),
                            child: const Text('Back to Sign In'),
                          ),
                        ),
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          _otpSent
                              ? 'Enter the OTP sent to your registered contact and choose a new password.'
                              : 'Enter your registered email or mobile number to receive a password reset OTP.',
                          style: TextStyle(color: c.textSecondary, fontSize: 13),
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _identifierCtrl,
                          enabled: !_otpSent,
                          style: TextStyle(color: c.textPrimary),
                          decoration: InputDecoration(
                            labelText: 'Email or Mobile Number',
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                        ),
                        if (_otpSent) ...[
                          const SizedBox(height: 14),
                          TextField(
                            controller: _otpCtrl,
                            keyboardType: TextInputType.number,
                            style: TextStyle(color: c.textPrimary),
                            decoration: InputDecoration(
                              labelText: 'OTP Code',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          TextField(
                            controller: _newPasswordCtrl,
                            obscureText: true,
                            style: TextStyle(color: c.textPrimary),
                            decoration: InputDecoration(
                              labelText: 'New Password',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: 18),
                        ElevatedButton(
                          onPressed: _isLoading
                              ? null
                              : (_otpSent ? _resetPassword : _sendOtp),
                          style: ElevatedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          child: _isLoading
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2),
                                )
                              : Text(_otpSent ? 'Reset Password' : 'Send OTP'),
                        ),
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
