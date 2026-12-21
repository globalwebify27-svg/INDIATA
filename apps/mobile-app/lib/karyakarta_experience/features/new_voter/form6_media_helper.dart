import 'package:camera/camera.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:image_picker/image_picker.dart';
import '../../../shared/design_system/portal_tokens.dart';

class Form6PickedDocument {
  final Uint8List bytes;
  final String fileName;
  final String mimeType;
  final int originalSize;
  final int compressedSize;
  final bool isImage;

  const Form6PickedDocument({
    required this.bytes,
    required this.fileName,
    required this.mimeType,
    required this.originalSize,
    required this.compressedSize,
    required this.isImage,
  });

  String get sizeSummary {
    final kb = (compressedSize / 1024).ceil();
    if (originalSize > compressedSize && isImage) {
      final origKb = (originalSize / 1024).ceil();
      return '${kb}KB (compressed from ${origKb}KB)';
    }
    return '${kb}KB';
  }
}

class Form6MediaHelper {
  static final ImagePicker _picker = ImagePicker();

  static Future<Uint8List> compressImageForFieldNetwork(
    Uint8List rawBytes, {
    int maxWidth = 1200,
    int maxHeight = 1200,
    int quality = 74,
  }) async {
    if (kIsWeb || rawBytes.lengthInBytes <= 180 * 1024) {
      return rawBytes;
    }
    try {
      final compressed = await FlutterImageCompress.compressWithList(
        rawBytes,
        minWidth: maxWidth,
        minHeight: maxHeight,
        quality: quality,
        format: CompressFormat.jpeg,
      );
      if (compressed.isNotEmpty && compressed.length < rawBytes.length) {
        return Uint8List.fromList(compressed);
      }
    } catch (_) {
      // Fallback to original bytes on unsupported platforms/emulators
    }
    return rawBytes;
  }

  static Future<Form6PickedDocument?> capturePassportPhotoWithFrame(
    BuildContext context, {
    required PortalTokens tokens,
  }) async {
    if (!kIsWeb) {
      final capturedBytes = await Navigator.of(context).push<Uint8List>(
        MaterialPageRoute<Uint8List>(
          fullscreenDialog: true,
          builder: (_) => _FaceAlignmentCameraPage(tokens: tokens),
        ),
      );
      if (capturedBytes != null) {
        final compressed = await compressImageForFieldNetwork(
          capturedBytes,
          maxWidth: 900,
          maxHeight: 1100,
          quality: 78,
        );
        return Form6PickedDocument(
          bytes: compressed,
          fileName: 'passport_photo_${DateTime.now().millisecondsSinceEpoch}.jpg',
          mimeType: 'image/jpeg',
          originalSize: capturedBytes.lengthInBytes,
          compressedSize: compressed.lengthInBytes,
          isImage: true,
        );
      }
      return null;
    }

    return pickFromGallery(imageOnly: true);
  }

  static Future<Form6PickedDocument?> captureDocumentFromCamera() async {
    try {
      final XFile? file = await _picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
        maxWidth: 1600,
      );
      if (file == null) return null;
      final raw = await file.readAsBytes();
      final compressed = await compressImageForFieldNetwork(raw);
      return Form6PickedDocument(
        bytes: compressed,
        fileName: file.name.isNotEmpty
            ? file.name
            : 'doc_${DateTime.now().millisecondsSinceEpoch}.jpg',
        mimeType: 'image/jpeg',
        originalSize: raw.lengthInBytes,
        compressedSize: compressed.lengthInBytes,
        isImage: true,
      );
    } catch (_) {
      return null;
    }
  }

  static Future<Form6PickedDocument?> pickFromGallery({
    bool imageOnly = false,
  }) async {
    if (imageOnly) {
      final XFile? file = await _picker.pickImage(
        source: ImageSource.gallery,
        imageQuality: 88,
        maxWidth: 1400,
      );
      if (file == null) return null;
      final raw = await file.readAsBytes();
      final lower = file.name.toLowerCase();
      final isPng = lower.endsWith('.png');
      final compressed = isPng
          ? raw
          : await compressImageForFieldNetwork(
              raw,
              maxWidth: 1000,
              maxHeight: 1200,
              quality: 78,
            );
      return Form6PickedDocument(
        bytes: compressed,
        fileName: file.name.isNotEmpty
            ? file.name
            : 'photo_${DateTime.now().millisecondsSinceEpoch}.jpg',
        mimeType: isPng && compressed == raw ? 'image/png' : 'image/jpeg',
        originalSize: raw.lengthInBytes,
        compressedSize: compressed.lengthInBytes,
        isImage: true,
      );
    }

    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['jpg', 'jpeg', 'png', 'pdf'],
      withData: true,
    );
    if (result == null || result.files.isEmpty) return null;
    final picked = result.files.first;
    final raw = picked.bytes;
    if (raw == null || raw.isEmpty) return null;

    final lowerName = picked.name.toLowerCase();
    final isPdf = lowerName.endsWith('.pdf');
    final isPng = lowerName.endsWith('.png');

    if (isPdf) {
      return Form6PickedDocument(
        bytes: raw,
        fileName: picked.name,
        mimeType: 'application/pdf',
        originalSize: raw.lengthInBytes,
        compressedSize: raw.lengthInBytes,
        isImage: false,
      );
    }

    final compressed = isPng
        ? raw
        : await compressImageForFieldNetwork(raw);

    return Form6PickedDocument(
      bytes: compressed,
      fileName: picked.name,
      mimeType: isPng && compressed == raw ? 'image/png' : 'image/jpeg',
      originalSize: raw.lengthInBytes,
      compressedSize: compressed.lengthInBytes,
      isImage: true,
    );
  }
}

class _FaceAlignmentCameraPage extends StatefulWidget {
  final PortalTokens tokens;

  const _FaceAlignmentCameraPage({required this.tokens});

  @override
  State<_FaceAlignmentCameraPage> createState() =>
      _FaceAlignmentCameraPageState();
}

class _FaceAlignmentCameraPageState extends State<_FaceAlignmentCameraPage> {
  List<CameraDescription> _cameras = const [];
  CameraController? _controller;
  int _selectedCameraIndex = 0;
  bool _initializing = true;
  bool _capturing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _initCamera();
  }

  Future<void> _initCamera() async {
    try {
      final cams = await availableCameras();
      if (cams.isEmpty) {
        if (!mounted) return;
        setState(() {
          _error = 'No camera detected. Using standard device camera fallback.';
          _initializing = false;
        });
        return;
      }
      _cameras = cams;
      await _startController(_cameras[_selectedCameraIndex]);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to open live camera preview.';
        _initializing = false;
      });
    }
  }

  Future<void> _startController(CameraDescription desc) async {
    await _controller?.dispose();
    final ctrl = CameraController(
      desc,
      ResolutionPreset.medium,
      enableAudio: false,
    );
    await ctrl.initialize();
    if (!mounted) {
      await ctrl.dispose();
      return;
    }
    setState(() {
      _controller = ctrl;
      _initializing = false;
      _error = null;
    });
  }

  Future<void> _switchCamera() async {
    if (_cameras.length < 2) return;
    setState(() => _initializing = true);
    _selectedCameraIndex = (_selectedCameraIndex + 1) % _cameras.length;
    await _startController(_cameras[_selectedCameraIndex]);
  }

  Future<void> _capture() async {
    final ctrl = _controller;
    if (ctrl == null || !ctrl.value.isInitialized || _capturing) return;
    setState(() => _capturing = true);
    try {
      final file = await ctrl.takePicture();
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      Navigator.of(context).pop(bytes);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _capturing = false;
        _error = 'Failed to capture photo. Please try again.';
      });
    }
  }

  Future<void> _fallbackCapture() async {
    final file = await ImagePicker().pickImage(
      source: ImageSource.camera,
      imageQuality: 85,
      maxWidth: 1200,
    );
    if (file == null || !mounted) return;
    final bytes = await file.readAsBytes();
    if (!mounted) return;
    Navigator.of(context).pop(bytes);
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: const Text(
          'Align Face for Passport Photo',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
        actions: [
          if (_cameras.length > 1)
            IconButton(
              icon: const Icon(Icons.cameraswitch_rounded),
              onPressed: _switchCamera,
            ),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          if (_initializing)
            const Center(
              child: CircularProgressIndicator(color: Colors.white),
            )
          else if (_controller != null && _controller!.value.isInitialized)
            CameraPreview(_controller!)
          else
            Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.camera_alt_outlined,
                        color: Colors.white70, size: 48),
                    const SizedBox(height: 12),
                    Text(
                      _error ?? 'Camera unavailable',
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Colors.white70),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton.icon(
                      onPressed: _fallbackCapture,
                      icon: const Icon(Icons.camera_rounded),
                      label: const Text('Open Device Camera'),
                    ),
                  ],
                ),
              ),
            ),

          // Passport 4.5 x 3.5 cm Face-Alignment Frame Overlay
          if (_controller != null && _controller!.value.isInitialized)
            IgnorePointer(
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 230,
                      height: 295,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: const Color(0xFF38BDF8),
                          width: 2.5,
                        ),
                      ),
                      child: Center(
                        child: Container(
                          width: 150,
                          height: 195,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(95),
                            border: Border.all(
                              color: Colors.white.withOpacity(0.85),
                              width: 2,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withOpacity(0.65),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: const Text(
                        'Center applicant face inside oval (4.5 x 3.5 cm)',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),

          if (_controller != null && _controller!.value.isInitialized)
            Positioned(
              left: 0,
              right: 0,
              bottom: 30,
              child: Center(
                child: GestureDetector(
                  onTap: _capture,
                  child: Container(
                    width: 72,
                    height: 72,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white,
                      border: Border.all(
                        color: widget.tokens.primary,
                        width: 4,
                      ),
                    ),
                    child: _capturing
                        ? const Padding(
                            padding: EdgeInsets.all(18),
                            child: CircularProgressIndicator(strokeWidth: 3),
                          )
                        : Icon(
                            Icons.camera_alt_rounded,
                            color: widget.tokens.primary,
                            size: 30,
                          ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
