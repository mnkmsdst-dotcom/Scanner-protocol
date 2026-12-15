BMH Patient Barcode Scanner - Mobile Prototype

FILES
- index.html: page structure
- style.css: responsive mobile-first styling
- app.js: barcode scanning and demo patient lookup
- assets/bmh-card-reference.jpg: reference image from the supplied registration-card photo

TEST
1. Keep all files in the same folder structure.
2. Upload the contents to a GitHub repository.
3. Enable GitHub Pages (HTTPS).
4. Open the published page on a phone using Chrome or Safari.
5. Allow camera permission and tap Start scanner.
6. For a quick lookup test, enter 725724 in Manual test.

DEMO LOOKUP
app.js contains a single synthetic demo record with key 725724.
The name is DEMO PATIENT, not a real patient identity. Change only to synthetic/approved test data.

IMPORTANT
A barcode scan reads only the encoded value. To obtain real patient name, DOB and gender,
the app must query an authorised BMH HIS/EMR API or approved database. This package has no
HIS connection and must not be used to store or expose real patient data.
Camera access requires HTTPS or localhost. ZXing is loaded from a CDN, so internet access
is required unless the library is hosted locally.
