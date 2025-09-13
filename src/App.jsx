import React, { useState, useRef } from 'react';

function App() {
  const [baselineImages, setBaselineImages] = useState([]);
  const [baselineAverage, setBaselineAverage] = useState(null);
  const [userImage, setUserImage] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);

  const fileInputRef = useRef(null);
  const userFileInputRef = useRef(null);

  // ================== IMAGE HELPERS ==================
  const loadImage = (file) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = reject;
      img.src = objectUrl;
    });
  };

  const resizeImage = (img, width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  };

  // ================== UPLOAD HANDLERS ==================
  const handleBaselineImagesUpload = async (event) => {
    const files = Array.from(event.target.files);
    if (files.length < 2) {
      alert('Please select at least 2 baseline images');
      return;
    }

    setLoading(true);
    setProgress(0);

    try {
      const images = [];
      for (let i = 0; i < files.length; i++) {
        const img = await loadImage(files[i]);
        if (i === 0) {
          images.push(resizeImage(img, img.width, img.height));
        } else {
          images.push(resizeImage(img, images[0].width, images[0].height));
        }
        setProgress(Math.round(((i + 1) / files.length) * 100));
      }

      setBaselineImages(images);

      // calculate average baseline green
      const avg = calculateBaselineGreen(images);
      setBaselineAverage({ data: avg, width: images[0].width, height: images[0].height });
    } catch (err) {
      console.error('Error processing baseline images:', err);
    }

    setLoading(false);
  };

  const handleUserImageUpload = async (event) => {
    const file = event.target.files[0];
    if (!file || !baselineImages.length) return;

    try {
      const img = await loadImage(file);
      const resizedImg = resizeImage(img, baselineImages[0].width, baselineImages[0].height);
      setUserImage(resizedImg);
    } catch (err) {
      console.error('Error processing user image:', err);
    }
  };

  // ================== ANALYSIS ==================
  const calculateBaselineGreen = (images) => {
    const len = images[0].data.length / 4;
    const avg = new Float32Array(len);

    for (let i = 0; i < images.length; i++) {
      const data = images[i].data;
      for (let j = 0; j < len; j++) {
        avg[j] += data[j * 4 + 1] / 255; // green channel
      }
    }
    for (let j = 0; j < len; j++) {
      avg[j] /= images.length;
    }
    return avg;
  };

  const extractGreenChannel = (imageData) => {
    const len = imageData.data.length / 4;
    const greens = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      greens[i] = imageData.data[i * 4 + 1] / 255;
    }
    return greens;
  };

  const detectChanges = (baseline, user) => {
    const mask = new Uint8ClampedArray(baseline.length);
    let changed = 0;

    for (let i = 0; i < baseline.length; i++) {
      if (baseline[i] > 0.2 && user[i] / baseline[i] < 0.8) {
        mask[i] = 1;
        changed++;
      }
    }
    return { mask, changeRatio: changed / baseline.length };
  };

  const createResultImage = (userImage, changeMask) => {
    const { width, height, data } = userImage;
    const output = new ImageData(width, height);

    for (let i = 0; i < data.length; i += 4) {
      output.data[i] = data[i];
      output.data[i + 1] = data[i + 1];
      output.data[i + 2] = data[i + 2];
      output.data[i + 3] = 255;
    }

    for (let i = 0; i < changeMask.length; i++) {
      if (changeMask[i]) {
        output.data[i * 4] = 255;     // red
        output.data[i * 4 + 1] = 0;
        output.data[i * 4 + 2] = 0;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(output, 0, 0);
    return canvas.toDataURL('image/png');
  };

  const detectDeforestation = () => {
    if (!baselineAverage || !userImage) {
      alert('Please upload baseline and user image');
      return;
    }

    setLoading(true);

    const userGreen = extractGreenChannel(userImage);
    const { mask, changeRatio } = detectChanges(baselineAverage.data, userGreen);
    const resultImage = createResultImage(userImage, mask);

    setResult({ changeRatio, resultImage });
    setLoading(false);
  };

  const downloadResult = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.resultImage;
    a.download = 'deforestation-detection.png';
    a.click();
  };

  // ================== UI ==================
  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-green-800 text-white p-6 shadow-md">
        <h1 className="text-3xl font-bold">🌳 Deforestation Detection System</h1>
      </header>

      <main className="flex-grow container mx-auto px-4 py-8">
        <div className="bg-white p-6 rounded-xl shadow-lg mb-8">
          <h2 className="text-xl font-semibold mb-4">Upload Images</h2>
          <div className="flex flex-col gap-4">
            <button onClick={() => fileInputRef.current.click()} className="bg-green-700 text-white px-4 py-2 rounded-lg">
              Upload Images
            </button>
            <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={handleBaselineImagesUpload} className="hidden" />

            <button onClick={() => userFileInputRef.current.click()} className="bg-green-700 text-white px-4 py-2 rounded-lg">
              Upload Baseline Image
            </button>
            <input ref={userFileInputRef} type="file" accept="image/*" onChange={handleUserImageUpload} className="hidden" />

            <button onClick={detectDeforestation} disabled={loading || !baselineAverage || !userImage} className="bg-red-600 text-white px-4 py-2 rounded-lg disabled:opacity-50">
              {loading ? 'Analyzing...' : 'Analyze for Deforestation'}
            </button>
          </div>

          {loading && <div className="w-full bg-gray-200 rounded-full h-2 mt-4"><div className="bg-green-600 h-2 rounded-full" style={{ width: `${progress}%` }}></div></div>}
        </div>

        {result && (
          <div className="bg-white p-6 rounded-xl shadow-lg">
            <h2 className="text-xl font-semibold mb-4">Results</h2>
            <p className="mb-4">
              Deforestation Ratio: {(result.changeRatio * 100).toFixed(2)}%
            </p>
            <img src={result.resultImage} alt="Detection Result" className="w-full rounded-lg mb-4" />
            <button onClick={downloadResult} className="bg-blue-600 text-white px-4 py-2 rounded-lg">
              Download Result
            </button>
          </div>
        )}
      </main>

      <footer className="bg-green-800 text-white p-4 text-center">
        © {new Date().getFullYear()} Deforestation Detection Project
      </footer>
    </div>
  );
}

export default App;
