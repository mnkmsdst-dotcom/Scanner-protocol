(() => {
  // DEMO ONLY. Replace with synthetic test data approved for prototype use.
  // Real patient lookup requires an authorised BMH HIS/EMR API.
  const DEMO_PATIENTS = {
    "725724": {
      patientNumber: "725724",
      patientName: "DEMO PATIENT",
      dob: "23-Dec-1999",
      gender: "Male"
    }
  };

  const $ = id => document.getElementById(id);
  const video = $("video");
  let reader = null;
  let scanControls = null;
  let currentPatient = null;
  let lastBarcode = "";
  let lastFormat = "";
  let permissionStream = null;

  function setStatus(message, type = "") {
    $("scannerStatus").textContent = message;
    $("scannerStatus").className = `status ${type}`;
  }
  function setPermission(state, message) {
    $("permissionIndicator").className = `permission-indicator ${state}`;
    $("permissionText").textContent = message;
  }
  function setValue(id, value) { $(id).textContent = value || "—"; }

  function clearPatient() {
    currentPatient = null;
    lastBarcode = "";
    lastFormat = "";
    setValue("patientName", "");
    setValue("patientNumber", "");
    setValue("patientDob", "");
    setValue("patientGender", "");
    setValue("barcodeValue", "Not scanned yet");
    setValue("lookupResult", "Waiting for scan");
    setValue("barcodeFormat", "");
    $("copyButton").disabled = true;
  }

  function findPatient(raw) {
    const value = String(raw || "").trim();
    const digitsOnly = value.replace(/\D/g, "");
    return DEMO_PATIENTS[value] || DEMO_PATIENTS[digitsOnly] || null;
  }

  function processBarcode(rawValue, format = "Manual input") {
    const raw = String(rawValue || "").trim();
    if (!raw) {
      setStatus("No barcode value detected. Keep the barcode in the guide and try again.", "error");
      return;
    }
    lastBarcode = raw;
    lastFormat = format;
    setValue("barcodeValue", raw);
    setValue("barcodeFormat", format);
    const patient = findPatient(raw);
    if (!patient) {
      currentPatient = null;
      setValue("patientName", "");
      setValue("patientNumber", "");
      setValue("patientDob", "");
      setValue("patientGender", "");
      setValue("lookupResult", "No matching demo patient");
      $("copyButton").disabled = true;
      setStatus(`Barcode decoded (${format}), but no local demo record matches "${raw}".`, "error");
      return;
    }
    currentPatient = patient;
    setValue("patientName", patient.patientName);
    setValue("patientNumber", patient.patientNumber);
    setValue("patientDob", patient.dob);
    setValue("patientGender", patient.gender);
    setValue("lookupResult", "Demo patient matched");
    $("copyButton").disabled = false;
    setStatus("Barcode decoded. Matching demo patient details displayed.", "success");
  }

  async function requestCameraPermission() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermission("denied", "Camera API unavailable");
      setStatus("This browser or page cannot access the camera. Open the page using HTTPS in Chrome or Safari.", "error");
      return;
    }
    if (!window.isSecureContext) {
      setPermission("denied", "Secure connection required");
      setStatus("Camera access requires HTTPS (GitHub Pages is HTTPS) or localhost. Do not open the HTML directly as a file.", "error");
      return;
    }
    try {
      setStatus("Requesting camera permission…");
      // Request permission explicitly. Stop this temporary stream; the scanner opens its own stream.
      permissionStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      permissionStream.getTracks().forEach(track => track.stop());
      permissionStream = null;
      setPermission("granted", "Camera permission granted");
      setStatus("Camera access granted. Select a camera and tap Start scanning.", "success");
      await populateCameras();
    } catch (error) {
      const denied = error.name === "NotAllowedError" || error.name === "SecurityError";
      setPermission("denied", denied ? "Camera permission blocked" : "Camera unavailable");
      let advice = "Check that your device has a working camera.";
      if (denied) advice = "Allow camera access in your browser's site settings, then reload this page.";
      if (error.name === "NotFoundError") advice = "No camera was found on this device.";
      setStatus(`${error.name || "Camera error"}: ${advice}`, "error");
    }
  }

  async function populateCameras() {
    if (!window.ZXing || !ZXing.BrowserMultiFormatReader) {
      setStatus("Scanner library did not load. Check internet connection and refresh.", "error");
      return;
    }
    try {
      const devices = await ZXing.BrowserCodeReader.listVideoInputDevices();
      const select = $("cameraSelect");
      const previous = select.value;
      select.innerHTML = "";
      if (!devices.length) {
        select.innerHTML = '<option value="">No camera detected</option>';
        return;
      }
      devices.forEach((device, index) => {
        const option = document.createElement("option");
        option.value = device.deviceId;
        option.textContent = device.label || `Camera ${index + 1}`;
        select.appendChild(option);
      });
      const rear = devices.find(device => /back|rear|environment/i.test(device.label));
      if (previous && devices.some(device => device.deviceId === previous)) select.value = previous;
      else if (rear) select.value = rear.deviceId;
    } catch (_) {
      // Camera permission may be needed before device labels are exposed.
    }
  }

  function stopScanner() {
    if (scanControls) {
      try { scanControls.stop(); } catch (_) {}
      scanControls = null;
    }
    if (reader) {
      try { reader.reset(); } catch (_) {}
      reader = null;
    }
    if (video.srcObject) {
      video.srcObject.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    }
    if (permissionStream) {
      permissionStream.getTracks().forEach(track => track.stop());
      permissionStream = null;
    }
    video.style.display = "none";
    $("cameraPlaceholder").style.display = "flex";
    $("scanGuide").style.display = "none";
    $("startButton").disabled = false;
    $("stopButton").disabled = true;
  }

  async function startScanner() {
    if (!window.isSecureContext) {
      setStatus("Camera access requires HTTPS or localhost. Publish on GitHub Pages and open the HTTPS link.", "error");
      return;
    }
    if (!window.ZXing || !ZXing.BrowserMultiFormatReader) {
      setStatus("Scanner library unavailable. Check internet access and refresh.", "error");
      return;
    }
    stopScanner();
    reader = new ZXing.BrowserMultiFormatReader();
    $("startButton").disabled = true;
    setStatus("Opening selected camera…");
    try {
      scanControls = await reader.decodeFromVideoDevice(
        $("cameraSelect").value || undefined,
        video,
        (result, error, controls) => {
          if (result) {
            processBarcode(result.getText(), result.getBarcodeFormat());
            if (controls) controls.stop();
            scanControls = null;
            $("startButton").disabled = false;
            $("stopButton").disabled = true;
            $("scanGuide").style.display = "none";
          }
        }
      );
      video.style.display = "block";
      $("cameraPlaceholder").style.display = "none";
      $("scanGuide").style.display = "block";
      $("stopButton").disabled = false;
      setPermission("granted", "Camera is active");
      setStatus("Scanning… Align the barcode inside the white guide.");
      await populateCameras();
    } catch (error) {
      $("startButton").disabled = false;
      $("stopButton").disabled = true;
      const denied = error.name === "NotAllowedError" || error.name === "SecurityError";
      setPermission(denied ? "denied" : "", denied ? "Camera permission blocked" : "Camera not active");
      setStatus(`${error.name || "Camera error"}: ${error.message || "Check camera permission and browser settings."}`, "error");
    }
  }

  $("permissionButton").addEventListener("click", requestCameraPermission);
  $("refreshCamerasButton").addEventListener("click", async () => {
    await populateCameras();
    setStatus("Camera list refreshed. If no camera appears, enable camera permission first.");
  });
  $("startButton").addEventListener("click", startScanner);
  $("stopButton").addEventListener("click", () => {
    stopScanner();
    setStatus("Scanner stopped.");
  });
  $("manualLookupButton").addEventListener("click", () => processBarcode($("manualValue").value));
  $("manualValue").addEventListener("keydown", event => {
    if (event.key === "Enter") processBarcode($("manualValue").value);
  });
  $("clearButton").addEventListener("click", () => {
    clearPatient();
    setStatus("Patient result cleared.");
  });
  $("copyButton").addEventListener("click", async () => {
    if (!currentPatient) return;
    const text = [
      `Patient Name: ${currentPatient.patientName}`,
      `Patient No.: ${currentPatient.patientNumber}`,
      `DOB: ${currentPatient.dob}`,
      `Gender: ${currentPatient.gender}`,
      `Barcode: ${lastBarcode}`,
      `Barcode format: ${lastFormat}`
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Patient details copied.", "success");
    } catch (_) {
      setStatus("Clipboard blocked. Select the displayed details and copy manually.", "error");
    }
  });
  window.addEventListener("pagehide", stopScanner);
  video.style.display = "none";
  populateCameras();
})();