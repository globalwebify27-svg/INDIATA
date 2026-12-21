import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../shared/api/repositories/portal_repositories.dart';
import '../../../shared/design_system/portal_tokens.dart';
import 'form6_media_helper.dart';
import 'form6_validators.dart';
import 'share_form_link_sheet.dart';

class KaryakartaNewVoterScreen extends StatefulWidget {
  final bool isDark;
  final String cadreName;
  final String constituencyName;

  const KaryakartaNewVoterScreen({
    super.key,
    required this.isDark,
    required this.cadreName,
    required this.constituencyName,
  });

  @override
  State<KaryakartaNewVoterScreen> createState() =>
      _KaryakartaNewVoterScreenState();
}

class _KaryakartaNewVoterScreenState extends State<KaryakartaNewVoterScreen> {
  late KaryakartaShareLinkData _linkData;
  bool _loadingLink = true;

  int _step = 1;
  String? _errorMsg;
  bool _isSubmitting = false;
  String _uploadingSlot = '';
  String? _submittedAppNo;
  String _idempotencyKey = _generateIdempotencyKey();

  static String _generateIdempotencyKey() {
    final rand = Random.secure();
    final suffix = List<int>.generate(8, (_) => rand.nextInt(16))
        .map((n) => n.toRadixString(16))
        .join();
    return 'nvr-mob-${DateTime.now().millisecondsSinceEpoch}-$suffix';
  }

  // Step 1 controllers
  final _firstNameEnCtrl = TextEditingController();
  final _middleNameEnCtrl = TextEditingController();
  final _lastNameEnCtrl = TextEditingController();
  final _firstNameLocalCtrl = TextEditingController();
  final _middleNameLocalCtrl = TextEditingController();
  final _lastNameLocalCtrl = TextEditingController();
  String _relativeType = 'Father';
  final _relativeNameCtrl = TextEditingController();
  String _dob = '';
  final _birthVillageCtrl = TextEditingController();
  final _birthDistrictCtrl = TextEditingController();
  final _birthStateCtrl = TextEditingController(text: 'Maharashtra');
  String _gender = 'Male';
  final _mobileCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  String _contactBelongsTo = 'Self';

  // Step 2 controllers
  final _houseNoCtrl = TextEditingController();
  final _streetCtrl = TextEditingController();
  final _townVillageCtrl = TextEditingController();
  final _pincodeCtrl = TextEditingController();
  final _addressDistrictCtrl = TextEditingController();
  final _addressStateCtrl = TextEditingController(text: 'Maharashtra');
  String _residingMonth = 'Aug';
  late String _residingYear;
  bool _hasAadhaar = true;
  final _aadhaarCtrl = TextEditingController();
  bool _hasDisability = false;
  String _disabilityCategory = Form6Constants.disabilityCategories.first;
  final _disabilityPctCtrl = TextEditingController(text: '40');
  final _familyNameCtrl = TextEditingController();
  final _familyEpicCtrl = TextEditingController();

  // Step 3 state
  String _photoFileName = '';
  String _photoUrl = '';
  Uint8List? _photoPreviewBytes;
  String _photoSizeHint = '';

  String _ageProofType = Form6Constants.ageProofTypes[1];
  String _ageProofFileName = '';
  String _ageProofUrl = '';
  Uint8List? _ageProofPreviewBytes;
  String _ageProofSizeHint = '';

  String _addressProofType = Form6Constants.addressProofTypes.first;
  String _addressProofFileName = '';
  String _addressProofUrl = '';
  Uint8List? _addressProofPreviewBytes;
  String _addressProofSizeHint = '';

  @override
  void initState() {
    super.initState();
    _residingYear = '${DateTime.now().year - 2}';
    _linkData = KaryakartaShareLinkHelper.buildFallback(
      cadreName: widget.cadreName,
      constituencyName: widget.constituencyName,
    );
    _loadShareLink();
  }

  @override
  void dispose() {
    _firstNameEnCtrl.dispose();
    _middleNameEnCtrl.dispose();
    _lastNameEnCtrl.dispose();
    _firstNameLocalCtrl.dispose();
    _middleNameLocalCtrl.dispose();
    _lastNameLocalCtrl.dispose();
    _relativeNameCtrl.dispose();
    _birthVillageCtrl.dispose();
    _birthDistrictCtrl.dispose();
    _birthStateCtrl.dispose();
    _mobileCtrl.dispose();
    _emailCtrl.dispose();
    _houseNoCtrl.dispose();
    _streetCtrl.dispose();
    _townVillageCtrl.dispose();
    _pincodeCtrl.dispose();
    _addressDistrictCtrl.dispose();
    _addressStateCtrl.dispose();
    _aadhaarCtrl.dispose();
    _disabilityPctCtrl.dispose();
    _familyNameCtrl.dispose();
    _familyEpicCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadShareLink() async {
    final resolved = await KaryakartaShareLinkHelper.fetchOrFallback(
      cadreName: widget.cadreName,
      constituencyName: widget.constituencyName,
    );
    if (!mounted) return;
    setState(() {
      _linkData = resolved;
      _loadingLink = false;
    });
  }

  void _resetForm() {
    setState(() {
      _step = 1;
      _errorMsg = null;
      _submittedAppNo = null;
      _uploadingSlot = '';
      _idempotencyKey = _generateIdempotencyKey();
      _firstNameEnCtrl.clear();
      _middleNameEnCtrl.clear();
      _lastNameEnCtrl.clear();
      _firstNameLocalCtrl.clear();
      _middleNameLocalCtrl.clear();
      _lastNameLocalCtrl.clear();
      _relativeType = 'Father';
      _relativeNameCtrl.clear();
      _dob = '';
      _birthVillageCtrl.clear();
      _birthDistrictCtrl.clear();
      _birthStateCtrl.text = 'Maharashtra';
      _gender = 'Male';
      _mobileCtrl.clear();
      _emailCtrl.clear();
      _contactBelongsTo = 'Self';
      _houseNoCtrl.clear();
      _streetCtrl.clear();
      _townVillageCtrl.clear();
      _pincodeCtrl.clear();
      _addressDistrictCtrl.clear();
      _addressStateCtrl.text = 'Maharashtra';
      _residingMonth = 'Aug';
      _residingYear = '${DateTime.now().year - 2}';
      _hasAadhaar = true;
      _aadhaarCtrl.clear();
      _hasDisability = false;
      _disabilityCategory = Form6Constants.disabilityCategories.first;
      _disabilityPctCtrl.text = '40';
      _familyNameCtrl.clear();
      _familyEpicCtrl.clear();
      _photoFileName = '';
      _photoUrl = '';
      _photoPreviewBytes = null;
      _photoSizeHint = '';
      _ageProofFileName = '';
      _ageProofUrl = '';
      _ageProofPreviewBytes = null;
      _ageProofSizeHint = '';
      _addressProofFileName = '';
      _addressProofUrl = '';
      _addressProofPreviewBytes = null;
      _addressProofSizeHint = '';
    });
  }

  void _autoTransliterateNames() {
    setState(() {
      _firstNameLocalCtrl.text =
          Form6Validators.quickTransliterateToDevanagari(_firstNameEnCtrl.text);
      _middleNameLocalCtrl.text =
          Form6Validators.quickTransliterateToDevanagari(_middleNameEnCtrl.text);
      _lastNameLocalCtrl.text =
          Form6Validators.quickTransliterateToDevanagari(_lastNameEnCtrl.text);
    });
  }

  Future<void> _pickDob() async {
    final now = DateTime.now();
    final initial = _dob.isNotEmpty
        ? (DateTime.tryParse(_dob) ?? DateTime(now.year - 20, now.month, now.day))
        : DateTime(now.year - 20, now.month, now.day);
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(1910),
      lastDate: now,
    );
    if (picked == null) return;
    final y = picked.year.toString().padLeft(4, '0');
    final m = picked.month.toString().padLeft(2, '0');
    final d = picked.day.toString().padLeft(2, '0');
    setState(() {
      _dob = '$y-$m-$d';
      _errorMsg = null;
    });
  }

  bool _validateStep(int targetStep) {
    if (targetStep == 1) {
      if (_firstNameEnCtrl.text.trim().isEmpty ||
          _lastNameEnCtrl.text.trim().isEmpty) {
        setState(() => _errorMsg = 'First Name and Surname (English) are required.');
        return false;
      }
      if (_relativeNameCtrl.text.trim().isEmpty) {
        setState(() => _errorMsg = "Relative's full name is required.");
        return false;
      }
      if (_dob.isEmpty) {
        setState(() => _errorMsg = 'Date of Birth is required.');
        return false;
      }
      if (Form6Validators.calculateAgeFromDob(_dob) < 18) {
        setState(
          () => _errorMsg =
              'Applicant must be at least 18 years old as per Form 6 rules.',
        );
        return false;
      }
      if (!Form6Validators.isValidMobile10(_mobileCtrl.text)) {
        setState(
          () => _errorMsg = 'Please enter a valid 10-digit mobile number.',
        );
        return false;
      }
      if (!Form6Validators.isValidEmailOptional(_emailCtrl.text)) {
        setState(() => _errorMsg = 'Please enter a valid email address.');
        return false;
      }
    }

    if (targetStep == 2) {
      if (_houseNoCtrl.text.trim().isEmpty ||
          _townVillageCtrl.text.trim().isEmpty) {
        setState(
          () => _errorMsg = 'House/Flat No. and Town/Village are required.',
        );
        return false;
      }
      if (!Form6Validators.isValidPin6(_pincodeCtrl.text)) {
        setState(() => _errorMsg = 'Please enter a valid 6-digit PIN Code.');
        return false;
      }
      if (!Form6Validators.isValidOptionalAadhaar12(
          _aadhaarCtrl.text, _hasAadhaar)) {
        setState(
          () => _errorMsg =
              "Please enter a valid 12-digit Aadhaar number or check 'Does not have Aadhaar'.",
        );
        return false;
      }
      if (_hasDisability) {
        final pct = int.tryParse(_disabilityPctCtrl.text.trim());
        if (pct == null || pct < 0 || pct > 100) {
          setState(
            () => _errorMsg = 'Disability percentage must be between 0 and 100.',
          );
          return false;
        }
      }
    }

    if (targetStep == 3) {
      if (_photoUrl.isEmpty || _photoFileName.isEmpty) {
        setState(
          () => _errorMsg =
              'Passport-size photograph is mandatory before submitting.',
        );
        return false;
      }
      if (_ageProofUrl.isEmpty || _ageProofFileName.isEmpty) {
        setState(
          () => _errorMsg = 'Proof of Age document is mandatory before submitting.',
        );
        return false;
      }
      if (_addressProofUrl.isEmpty || _addressProofFileName.isEmpty) {
        setState(
          () => _errorMsg =
              'Proof of Address document is mandatory before submitting.',
        );
        return false;
      }
    }

    setState(() => _errorMsg = null);
    return true;
  }

  Future<void> _uploadPickedDoc(
    String slot,
    Form6PickedDocument? picked,
  ) async {
    if (picked == null) return;
    if (picked.bytes.lengthInBytes > 5 * 1024 * 1024) {
      setState(() => _errorMsg = 'File exceeds maximum 5 MB size limit.');
      return;
    }

    setState(() {
      _uploadingSlot = slot;
      _errorMsg = null;
    });

    try {
      String uploadedUrl;
      if (PortalRepositoryRegistry.instance.client.hasSession) {
        final res =
            await PortalRepositoryRegistry.instance.operations.uploadForm6Document(
          bytes: picked.bytes,
          fileName: picked.fileName,
          mimeType: picked.mimeType,
          docType: slot == 'photo' ? 'photo' : null,
        );
        final map = res.data is Map
            ? Map<String, dynamic>.from(res.data as Map)
            : <String, dynamic>{};
        uploadedUrl = (map['url'] ?? '').toString();
        if (uploadedUrl.isEmpty) {
          throw Exception('Upload succeeded but URL was missing.');
        }
      } else {
        // Offline / preview demo mode fallback
        uploadedUrl = '/uploads/form6/preview/${picked.fileName}';
      }

      if (!mounted) return;
      setState(() {
        if (slot == 'photo') {
          _photoFileName = picked.fileName;
          _photoUrl = uploadedUrl;
          _photoPreviewBytes = picked.isImage ? picked.bytes : null;
          _photoSizeHint = picked.sizeSummary;
        } else if (slot == 'ageProof') {
          _ageProofFileName = picked.fileName;
          _ageProofUrl = uploadedUrl;
          _ageProofPreviewBytes = picked.isImage ? picked.bytes : null;
          _ageProofSizeHint = picked.sizeSummary;
        } else {
          _addressProofFileName = picked.fileName;
          _addressProofUrl = uploadedUrl;
          _addressProofPreviewBytes = picked.isImage ? picked.bytes : null;
          _addressProofSizeHint = picked.sizeSummary;
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _errorMsg = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) {
        setState(() => _uploadingSlot = '');
      }
    }
  }

  Future<void> _showPhotoSourceSheet(PortalTokens tokens) async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: tokens.cardBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Passport-Size Photograph',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: tokens.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: tokens.primary.withOpacity(0.14),
                  child: Icon(Icons.camera_alt_rounded, color: tokens.primary),
                ),
                title: Text(
                  'Take Photo',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: tokens.textPrimary,
                  ),
                ),
                subtitle: Text(
                  'Opens camera with face-alignment frame',
                  style: TextStyle(fontSize: 11.5, color: tokens.textSecondary),
                ),
                onTap: () async {
                  Navigator.of(ctx).pop();
                  final doc = await Form6MediaHelper.capturePassportPhotoWithFrame(
                    context,
                    tokens: tokens,
                  );
                  await _uploadPickedDoc('photo', doc);
                },
              ),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: tokens.purple.withOpacity(0.14),
                  child: Icon(Icons.photo_library_rounded, color: tokens.purple),
                ),
                title: Text(
                  'Choose from Gallery',
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: tokens.textPrimary,
                  ),
                ),
                subtitle: Text(
                  'Select JPG or PNG (auto-compressed)',
                  style: TextStyle(fontSize: 11.5, color: tokens.textSecondary),
                ),
                onTap: () async {
                  Navigator.of(ctx).pop();
                  final doc =
                      await Form6MediaHelper.pickFromGallery(imageOnly: true);
                  await _uploadPickedDoc('photo', doc);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _submitForm() async {
    if (!_validateStep(1)) {
      setState(() => _step = 1);
      return;
    }
    if (!_validateStep(2)) {
      setState(() => _step = 2);
      return;
    }
    if (!_validateStep(3)) {
      setState(() => _step = 3);
      return;
    }

    setState(() {
      _isSubmitting = true;
      _errorMsg = null;
    });

    try {
      final aadhaarDigits = _hasAadhaar
          ? _aadhaarCtrl.text.replaceAll(RegExp(r'\D'), '')
          : '';
      final payload = <String, dynamic>{
        'status': 'SUBMITTED',
        'firstNameEn': _firstNameEnCtrl.text.trim(),
        if (_middleNameEnCtrl.text.trim().isNotEmpty)
          'middleNameEn': _middleNameEnCtrl.text.trim(),
        'lastNameEn': _lastNameEnCtrl.text.trim(),
        if (_firstNameLocalCtrl.text.trim().isNotEmpty)
          'firstNameLocal': _firstNameLocalCtrl.text.trim(),
        if (_middleNameLocalCtrl.text.trim().isNotEmpty)
          'middleNameLocal': _middleNameLocalCtrl.text.trim(),
        if (_lastNameLocalCtrl.text.trim().isNotEmpty)
          'lastNameLocal': _lastNameLocalCtrl.text.trim(),
        'relativeType': _relativeType,
        'relativeName': _relativeNameCtrl.text.trim(),
        'dob': _dob,
        if (_birthVillageCtrl.text.trim().isNotEmpty)
          'birthVillage': _birthVillageCtrl.text.trim(),
        if (_birthDistrictCtrl.text.trim().isNotEmpty)
          'birthDistrict': _birthDistrictCtrl.text.trim(),
        if (_birthStateCtrl.text.trim().isNotEmpty)
          'birthState': _birthStateCtrl.text.trim(),
        'gender': _gender,
        'mobile': Form6Validators.normalizeMobile10(_mobileCtrl.text),
        if (_emailCtrl.text.trim().isNotEmpty) 'email': _emailCtrl.text.trim(),
        'contactBelongsTo': _contactBelongsTo,
        'houseNo': _houseNoCtrl.text.trim(),
        if (_streetCtrl.text.trim().isNotEmpty)
          'streetLocality': _streetCtrl.text.trim(),
        'townVillage': _townVillageCtrl.text.trim(),
        'pincode': _pincodeCtrl.text.trim(),
        if (_addressDistrictCtrl.text.trim().isNotEmpty)
          'addressDistrict': _addressDistrictCtrl.text.trim(),
        if (_addressStateCtrl.text.trim().isNotEmpty)
          'addressState': _addressStateCtrl.text.trim(),
        'residingSinceMonth': _residingMonth,
        'residingSinceYear': _residingYear,
        'hasAadhaar': _hasAadhaar,
        if (aadhaarDigits.isNotEmpty) 'aadhaarMasked': aadhaarDigits,
        'hasDisability': _hasDisability,
        if (_hasDisability) 'disabilityCategory': _disabilityCategory,
        if (_hasDisability)
          'disabilityPercentage':
              int.tryParse(_disabilityPctCtrl.text.trim()) ?? 40,
        if (_familyNameCtrl.text.trim().isNotEmpty)
          'familyMemberName': _familyNameCtrl.text.trim(),
        if (_familyEpicCtrl.text.trim().isNotEmpty)
          'familyMemberEpic': _familyEpicCtrl.text.trim().toUpperCase(),
        'photoFileName': _photoFileName,
        'photoUrl': _photoUrl,
        'ageProofType': _ageProofType,
        'ageProofFileName': _ageProofFileName,
        'ageProofUrl': _ageProofUrl,
        'addressProofType': _addressProofType,
        'addressProofFileName': _addressProofFileName,
        'addressProofUrl': _addressProofUrl,
      };

      String appNo;
      if (PortalRepositoryRegistry.instance.client.hasSession) {
        final res = await PortalRepositoryRegistry.instance.operations
            .submitForm6Registration(payload, idempotencyKey: _idempotencyKey);
        final map = res.data is Map
            ? Map<String, dynamic>.from(res.data as Map)
            : <String, dynamic>{};
        appNo = (map['applicationNo'] ?? '').toString();
        if (appNo.isEmpty) {
          throw Exception('Registration saved without a Reference ID.');
        }
      } else {
        appNo = 'F6-${DateTime.now().year}-${DateTime.now().millisecondsSinceEpoch % 900000 + 100000}';
      }

      if (!mounted) return;
      setState(() => _submittedAppNo = appNo);
    } catch (err) {
      if (!mounted) return;
      setState(() => _errorMsg = err.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = PortalTokens.karyakarta(widget.isDark);

    if (_submittedAppNo != null) {
      return _buildConfirmationView(tokens);
    }

    return Column(
      children: [
        // Sticky Top Action Bar: Share Form Link
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          decoration: BoxDecoration(
            color: tokens.scaffoldBg,
            border: Border(bottom: BorderSide(color: tokens.border)),
          ),
          child: ShareFormLinkStickyCard(
            tokens: tokens,
            linkData: _linkData,
            isLoading: _loadingLink,
            onOpenShareSheet: () => showShareFormLinkSheet(
              context,
              tokens: tokens,
              linkData: _linkData,
            ),
          ),
        ),

        // 3-Step Progress Header
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          decoration: BoxDecoration(
            color: tokens.cardBg,
            border: Border(bottom: BorderSide(color: tokens.border)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Add New Voter (Form 6)',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                      color: tokens.textPrimary,
                    ),
                  ),
                  Text(
                    'Step $_step of 3',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: tokens.primary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [1, 2, 3].map((idx) {
                  final active = _step >= idx;
                  return Expanded(
                    child: Container(
                      margin: EdgeInsets.only(right: idx < 3 ? 6 : 0),
                      height: 5,
                      decoration: BoxDecoration(
                        color: active ? tokens.primary : tokens.border,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
        ),

        // Scrollable Step Form Body
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(14),
            children: [
              if (_errorMsg != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: tokens.danger.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: tokens.danger.withOpacity(0.4)),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.error_outline, color: tokens.danger, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _errorMsg!,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: tokens.danger,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (_step == 1) _buildStep1(tokens),
              if (_step == 2) _buildStep2(tokens),
              if (_step == 3) _buildStep3(tokens),
              const SizedBox(height: 16),
            ],
          ),
        ),

        // Sticky Full-Width Bottom Navigation Footer
        Container(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
          decoration: BoxDecoration(
            color: tokens.cardBg,
            border: Border(top: BorderSide(color: tokens.border)),
          ),
          child: SafeArea(
            top: false,
            child: Row(
              children: [
                if (_step > 1) ...[
                  Expanded(
                    flex: 2,
                    child: OutlinedButton(
                      onPressed: _isSubmitting
                          ? null
                          : () => setState(() {
                                _step -= 1;
                                _errorMsg = null;
                              }),
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      child: const Text(
                        'Back',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  flex: 3,
                  child: ElevatedButton(
                    onPressed: (_isSubmitting || _uploadingSlot.isNotEmpty)
                        ? null
                        : () {
                            if (_step < 3) {
                              if (_validateStep(_step)) {
                                setState(() => _step += 1);
                              }
                            } else {
                              _submitForm();
                            }
                          },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: tokens.primary,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Text(
                      _isSubmitting
                          ? 'Submitting...'
                          : _step < 3
                              ? 'Continue'
                              : 'Submit Voter Registration',
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildConfirmationView(PortalTokens tokens) {
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: tokens.cardBg,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: tokens.border),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: const Color(0xFF10B981).withOpacity(0.15),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check_circle_rounded,
                  color: Color(0xFF10B981),
                  size: 40,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'New Voter Registration Submitted Successfully',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w900,
                  color: tokens.textPrimary,
                ),
              ),
              const SizedBox(height: 12),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: tokens.surfaceElevated,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: tokens.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Flexible(
                      child: Text(
                        'Reference ID: $_submittedAppNo',
                        style: TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: tokens.primary,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    InkWell(
                      onTap: () async {
                        await Clipboard.setData(
                          ClipboardData(text: _submittedAppNo ?? ''),
                        );
                        if (!mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Reference ID copied!'),
                            duration: Duration(seconds: 2),
                          ),
                        );
                      },
                      child: Icon(Icons.copy_rounded,
                          size: 16, color: tokens.primary),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: _resetForm,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: tokens.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  icon: const Icon(Icons.add_rounded),
                  label: const Text(
                    'Register Another Voter',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed: () => showShareFormLinkSheet(
                    context,
                    tokens: tokens,
                    linkData: _linkData,
                  ),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  icon: const Icon(Icons.share_rounded),
                  label: const Text(
                    'Share Form Link',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildStep1(PortalTokens tokens) {
    final age = Form6Validators.calculateAgeFromDob(_dob);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _sectionLabel('Full Name (English) *', tokens),
            TextButton.icon(
              onPressed: _autoTransliterateNames,
              icon: Icon(Icons.auto_fix_high_rounded,
                  size: 15, color: tokens.purple),
              label: Text(
                'Auto-Transliterate',
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: tokens.purple,
                ),
              ),
            ),
          ],
        ),
        _textField(_firstNameEnCtrl, 'First Name *', tokens),
        const SizedBox(height: 8),
        _textField(_middleNameEnCtrl, 'Middle Name', tokens),
        const SizedBox(height: 8),
        _textField(_lastNameEnCtrl, 'Surname *', tokens),
        const SizedBox(height: 14),
        _sectionLabel('Full Name (State Official Language)', tokens),
        const SizedBox(height: 6),
        _textField(_firstNameLocalCtrl, 'पहिले नाव', tokens),
        const SizedBox(height: 8),
        _textField(_middleNameLocalCtrl, 'मधले नाव', tokens),
        const SizedBox(height: 8),
        _textField(_lastNameLocalCtrl, 'आडनाव', tokens),
        const SizedBox(height: 14),
        _sectionLabel("Relative's Details *", tokens),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          value: _relativeType,
          decoration: _inputDeco('Relationship', tokens),
          items: Form6Constants.relativeTypes
              .map((r) => DropdownMenuItem(value: r, child: Text(r)))
              .toList(),
          onChanged: (v) {
            if (v != null) setState(() => _relativeType = v);
          },
        ),
        const SizedBox(height: 8),
        _textField(_relativeNameCtrl, "Relative's Full Name *", tokens),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            _sectionLabel('Date & Place of Birth *', tokens),
            if (_dob.isNotEmpty)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: (age >= 18 ? tokens.secondary : tokens.danger)
                      .withOpacity(0.15),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  '$age yrs',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: age >= 18 ? tokens.secondary : tokens.danger,
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 6),
        InkWell(
          onTap: _pickDob,
          borderRadius: BorderRadius.circular(12),
          child: InputDecorator(
            decoration: _inputDeco('Date of Birth (Age >= 18) *', tokens),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  _dob.isEmpty ? 'Select Date of Birth' : _dob,
                  style: TextStyle(
                    color: _dob.isEmpty ? tokens.textMuted : tokens.textPrimary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Icon(Icons.calendar_today_rounded,
                    size: 18, color: tokens.primary),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _textField(_birthVillageCtrl, 'Village / Town', tokens),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _textField(_birthDistrictCtrl, 'Birth District', tokens),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _textField(_birthStateCtrl, 'Birth State', tokens),
        const SizedBox(height: 14),
        _sectionLabel('Gender *', tokens),
        const SizedBox(height: 6),
        Row(
          children: Form6Constants.genders.map((g) {
            final selected = _gender == g;
            return Expanded(
              child: Padding(
                padding: EdgeInsets.only(
                  right: g == Form6Constants.genders.last ? 0 : 6,
                ),
                child: InkWell(
                  onTap: () => setState(() => _gender = g),
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    decoration: BoxDecoration(
                      color: selected
                          ? tokens.primary.withOpacity(0.14)
                          : tokens.cardBg,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: selected ? tokens.primary : tokens.border,
                        width: selected ? 1.5 : 1,
                      ),
                    ),
                    child: Text(
                      g,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: selected ? tokens.primary : tokens.textPrimary,
                      ),
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: 14),
        _sectionLabel('Contact Details *', tokens),
        const SizedBox(height: 6),
        _textField(
          _mobileCtrl,
          '10-digit Mobile Number *',
          tokens,
          keyboardType: TextInputType.phone,
        ),
        const SizedBox(height: 8),
        _textField(
          _emailCtrl,
          'Email ID (Optional)',
          tokens,
          keyboardType: TextInputType.emailAddress,
        ),
        const SizedBox(height: 8),
        Row(
          children: ['Self', 'Relative'].map((who) {
            final selected = _contactBelongsTo == who;
            return Expanded(
              child: Padding(
                padding: EdgeInsets.only(right: who == 'Self' ? 8 : 0),
                child: InkWell(
                  onTap: () => setState(() => _contactBelongsTo = who),
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    decoration: BoxDecoration(
                      color: selected
                          ? tokens.primary.withOpacity(0.14)
                          : tokens.cardBg,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: selected ? tokens.primary : tokens.border,
                      ),
                    ),
                    child: Text(
                      who,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: selected ? tokens.primary : tokens.textPrimary,
                      ),
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }

  Widget _buildStep2(PortalTokens tokens) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionLabel('Present Residential Address *', tokens),
        const SizedBox(height: 6),
        _textField(_houseNoCtrl, 'House / Flat No. *', tokens),
        const SizedBox(height: 8),
        _textField(_streetCtrl, 'Street / Locality', tokens),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _textField(_townVillageCtrl, 'Town / Village *', tokens),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _textField(
                _pincodeCtrl,
                'PIN Code (6 digits) *',
                tokens,
                keyboardType: TextInputType.number,
                maxLength: 6,
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: _textField(_addressDistrictCtrl, 'District', tokens),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _textField(_addressStateCtrl, 'State', tokens),
            ),
          ],
        ),
        const SizedBox(height: 14),
        _sectionLabel('Residing Since', tokens),
        const SizedBox(height: 6),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _residingMonth,
                decoration: _inputDeco('Month', tokens),
                items: Form6Constants.months
                    .map((m) => DropdownMenuItem(value: m, child: Text(m)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _residingMonth = v);
                },
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: DropdownButtonFormField<String>(
                value: _residingYear,
                decoration: _inputDeco('Year', tokens),
                items: Form6Constants.years
                    .map((y) => DropdownMenuItem(value: y, child: Text(y)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _residingYear = v);
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        _sectionLabel('Aadhaar Number (Optional)', tokens),
        const SizedBox(height: 6),
        TextFormField(
          controller: _aadhaarCtrl,
          enabled: _hasAadhaar,
          keyboardType: TextInputType.number,
          maxLength: 14,
          decoration: _inputDeco('4321-5678-9012', tokens).copyWith(
            counterText: '',
          ),
          onChanged: (val) {
            final formatted = Form6Validators.formatAadhaar12(val);
            if (formatted != val) {
              _aadhaarCtrl.value = TextEditingValue(
                text: formatted,
                selection: TextSelection.collapsed(offset: formatted.length),
              );
            }
          },
        ),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: !_hasAadhaar,
          onChanged: (checked) {
            final doesNotHave = checked ?? false;
            setState(() {
              _hasAadhaar = !doesNotHave;
              if (doesNotHave) _aadhaarCtrl.clear();
            });
          },
          title: Text(
            'Does not have Aadhaar',
            style: TextStyle(fontSize: 12.5, color: tokens.textPrimary),
          ),
          controlAffinity: ListTileControlAffinity.leading,
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            color: tokens.cardBg,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: tokens.border),
          ),
          child: ExpansionTile(
            initiallyExpanded: false,
            title: Text(
              'Optional Details (Disability & Family EPIC)',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: tokens.textPrimary,
              ),
            ),
            childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            children: [
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(
                  'Person with Disability',
                  style: TextStyle(fontSize: 12.5, color: tokens.textPrimary),
                ),
                value: _hasDisability,
                onChanged: (v) => setState(() => _hasDisability = v),
              ),
              if (_hasDisability) ...[
                DropdownButtonFormField<String>(
                  value: _disabilityCategory,
                  decoration: _inputDeco('Disability Category', tokens),
                  items: Form6Constants.disabilityCategories
                      .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setState(() => _disabilityCategory = v);
                  },
                ),
                const SizedBox(height: 8),
                _textField(
                  _disabilityPctCtrl,
                  'Disability Percentage (%)',
                  tokens,
                  keyboardType: TextInputType.number,
                ),
                const SizedBox(height: 10),
              ],
              _textField(_familyNameCtrl, 'Enrolled Family Member Name', tokens),
              const SizedBox(height: 8),
              _textField(
                _familyEpicCtrl,
                'Enrolled Family Member EPIC Number',
                tokens,
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildStep3(PortalTokens tokens) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionLabel('Required Document Uploads *', tokens),
        const SizedBox(height: 4),
        Text(
          'Images are automatically compressed for slow field networks.',
          style: TextStyle(fontSize: 11.5, color: tokens.textSecondary),
        ),
        const SizedBox(height: 12),

        // 1. Passport Photo
        _docCard(
          tokens: tokens,
          title: '1. Passport-Size Photograph *',
          subtitle: 'Tap to Take Photo (face frame) or Choose from Gallery',
          fileName: _photoFileName,
          sizeHint: _photoSizeHint,
          previewBytes: _photoPreviewBytes,
          isUploading: _uploadingSlot == 'photo',
          onClear: () => setState(() {
            _photoFileName = '';
            _photoUrl = '';
            _photoPreviewBytes = null;
            _photoSizeHint = '';
          }),
          actions: [
            Expanded(
              child: ElevatedButton.icon(
                onPressed: _uploadingSlot.isNotEmpty
                    ? null
                    : () => _showPhotoSourceSheet(tokens),
                style: ElevatedButton.styleFrom(
                  backgroundColor: tokens.primary,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10),
                  ),
                ),
                icon: const Icon(Icons.add_a_photo_rounded, size: 17),
                label: Text(
                  _photoFileName.isEmpty
                      ? 'Take Photo / Upload'
                      : 'Replace Photo',
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // 2. Proof of Age
        _docCard(
          tokens: tokens,
          title: '2. Proof of Age / DOB *',
          subtitle: 'Select document type & capture or upload JPG/PNG/PDF',
          fileName: _ageProofFileName,
          sizeHint: _ageProofSizeHint,
          previewBytes: _ageProofPreviewBytes,
          isUploading: _uploadingSlot == 'ageProof',
          dropdown: DropdownButtonFormField<String>(
            value: _ageProofType,
            isExpanded: true,
            decoration: _inputDeco('Age Proof Type', tokens),
            items: Form6Constants.ageProofTypes
                .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                .toList(),
            onChanged: (v) {
              if (v != null) setState(() => _ageProofType = v);
            },
          ),
          onClear: () => setState(() {
            _ageProofFileName = '';
            _ageProofUrl = '';
            _ageProofPreviewBytes = null;
            _ageProofSizeHint = '';
          }),
          actions: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _uploadingSlot.isNotEmpty
                    ? null
                    : () async {
                        final doc =
                            await Form6MediaHelper.captureDocumentFromCamera();
                        await _uploadPickedDoc('ageProof', doc);
                      },
                icon: const Icon(Icons.camera_alt_rounded, size: 16),
                label: const Text('Camera'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: ElevatedButton.icon(
                onPressed: _uploadingSlot.isNotEmpty
                    ? null
                    : () async {
                        final doc = await Form6MediaHelper.pickFromGallery();
                        await _uploadPickedDoc('ageProof', doc);
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: tokens.primary,
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.upload_file_rounded, size: 16),
                label: const Text('Upload File'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // 3. Proof of Address
        _docCard(
          tokens: tokens,
          title: '3. Proof of Address *',
          subtitle: 'Select document type & capture or upload JPG/PNG/PDF',
          fileName: _addressProofFileName,
          sizeHint: _addressProofSizeHint,
          previewBytes: _addressProofPreviewBytes,
          isUploading: _uploadingSlot == 'addressProof',
          dropdown: DropdownButtonFormField<String>(
            value: _addressProofType,
            isExpanded: true,
            decoration: _inputDeco('Address Proof Type', tokens),
            items: Form6Constants.addressProofTypes
                .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                .toList(),
            onChanged: (v) {
              if (v != null) setState(() => _addressProofType = v);
            },
          ),
          onClear: () => setState(() {
            _addressProofFileName = '';
            _addressProofUrl = '';
            _addressProofPreviewBytes = null;
            _addressProofSizeHint = '';
          }),
          actions: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _uploadingSlot.isNotEmpty
                    ? null
                    : () async {
                        final doc =
                            await Form6MediaHelper.captureDocumentFromCamera();
                        await _uploadPickedDoc('addressProof', doc);
                      },
                icon: const Icon(Icons.camera_alt_rounded, size: 16),
                label: const Text('Camera'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: ElevatedButton.icon(
                onPressed: _uploadingSlot.isNotEmpty
                    ? null
                    : () async {
                        final doc = await Form6MediaHelper.pickFromGallery();
                        await _uploadPickedDoc('addressProof', doc);
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: tokens.primary,
                  foregroundColor: Colors.white,
                ),
                icon: const Icon(Icons.upload_file_rounded, size: 16),
                label: const Text('Upload File'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _docCard({
    required PortalTokens tokens,
    required String title,
    required String subtitle,
    required String fileName,
    required String sizeHint,
    required Uint8List? previewBytes,
    required bool isUploading,
    required VoidCallback onClear,
    required List<Widget> actions,
    Widget? dropdown,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: tokens.cardBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: fileName.isNotEmpty
              ? const Color(0xFF10B981).withOpacity(0.5)
              : tokens.border,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: tokens.textPrimary,
                      ),
                    ),
                    Text(
                      subtitle,
                      style: TextStyle(
                        fontSize: 11,
                        color: tokens.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              if (fileName.isNotEmpty)
                IconButton(
                  onPressed: onClear,
                  icon: Icon(Icons.delete_outline, color: tokens.danger, size: 20),
                ),
            ],
          ),
          if (dropdown != null) ...[
            const SizedBox(height: 10),
            dropdown,
          ],
          if (isUploading) ...[
            const SizedBox(height: 10),
            const LinearProgressIndicator(),
          ] else if (fileName.isNotEmpty) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFF10B981).withOpacity(0.08),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                children: [
                  if (previewBytes != null)
                    GestureDetector(
                      onTap: () => showDialog<void>(
                        context: context,
                        builder: (dCtx) => Dialog(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Padding(
                                padding: const EdgeInsets.all(12),
                                child: Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        title,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 13,
                                        ),
                                      ),
                                    ),
                                    IconButton(
                                      icon: const Icon(Icons.close_rounded),
                                      onPressed: () => Navigator.of(dCtx).pop(),
                                    ),
                                  ],
                                ),
                              ),
                              Image.memory(previewBytes, fit: BoxFit.contain),
                            ],
                          ),
                        ),
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.memory(
                          previewBytes,
                          width: 44,
                          height: 44,
                          fit: BoxFit.cover,
                        ),
                      ),
                    )
                  else
                    const Icon(Icons.picture_as_pdf_rounded,
                        color: Color(0xFF10B981), size: 28),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          fileName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: tokens.textPrimary,
                          ),
                        ),
                        if (sizeHint.isNotEmpty)
                          Text(
                            sizeHint,
                            style: TextStyle(
                              fontSize: 10.5,
                              color: tokens.textSecondary,
                            ),
                          ),
                      ],
                    ),
                  ),
                  const Icon(Icons.check_circle_rounded,
                      color: Color(0xFF10B981), size: 18),
                ],
              ),
            ),
          ],
          const SizedBox(height: 10),
          Row(children: actions),
        ],
      ),
    );
  }

  Widget _sectionLabel(String text, PortalTokens tokens) {
    return Text(
      text,
      style: TextStyle(
        fontSize: 12.5,
        fontWeight: FontWeight.w800,
        color: tokens.textPrimary,
      ),
    );
  }

  InputDecoration _inputDeco(String label, PortalTokens tokens) {
    return InputDecoration(
      labelText: label,
      isDense: true,
      filled: true,
      fillColor: tokens.surfaceElevated,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: tokens.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: tokens.border),
      ),
    );
  }

  Widget _textField(
    TextEditingController ctrl,
    String label,
    PortalTokens tokens, {
    TextInputType? keyboardType,
    int? maxLength,
  }) {
    return TextFormField(
      controller: ctrl,
      keyboardType: keyboardType,
      maxLength: maxLength,
      decoration: _inputDeco(label, tokens).copyWith(
        counterText: maxLength != null ? '' : null,
      ),
    );
  }
}
