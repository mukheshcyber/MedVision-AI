import { useEffect, useState } from "react";

const palette = [
  [0, [8, 12, 48]],
  [0.25, [88, 20, 150]],
  [0.5, [218, 30, 54]],
  [0.75, [255, 157, 32]],
  [1, [255, 250, 218]]
];

function colorFor(level) {
  const position = level / 255;
  const upperIndex = palette.findIndex(([stop]) => stop >= position);
  if (upperIndex <= 0) return palette[0][1];

  const [lowerStop, lowerColor] = palette[upperIndex - 1];
  const [upperStop, upperColor] = palette[upperIndex];
  const amount = (position - lowerStop) / (upperStop - lowerStop);
  return lowerColor.map((channel, index) =>
    Math.round(channel + (upperColor[index] - channel) * amount)
  );
}

function ThermalXrayPreview({ file }) {
  const [imageUrl, setImageUrl] = useState("");
  const [thermalReady, setThermalReady] = useState(false);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setThermalReady(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const createThermalView = image => {
    const canvas = document.getElementById("thermal-xray-canvas");
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!context) return;

    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const brightness = Math.round(
        pixels.data[index] * 0.299 +
        pixels.data[index + 1] * 0.587 +
        pixels.data[index + 2] * 0.114
      );
      const [red, green, blue] = colorFor(brightness);
      pixels.data[index] = red;
      pixels.data[index + 1] = green;
      pixels.data[index + 2] = blue;
    }
    context.putImageData(pixels, 0, 0);
    setThermalReady(true);
  };

  if (!imageUrl) return null;

  return (
    <div className="xray-preview">
      <div className="xray-preview-grid">
        <figure>
          <figcaption>Original X-ray</figcaption>
          <img src={imageUrl} alt="Uploaded chest X-ray in its original appearance" />
        </figure>
        <figure>
          <figcaption>Thermal-style view</figcaption>
          <img
            src={imageUrl}
            alt="Source used to create a thermal-style view"
            className="thermal-source"
            onLoad={event => createThermalView(event.currentTarget)}
          />
          <canvas
            id="thermal-xray-canvas"
            className={thermalReady ? "thermal-canvas" : "thermal-canvas thermal-pending"}
            aria-label="Thermal-style rendering of the X-ray"
          />
        </figure>
      </div>
      <p className="xray-preview-note">
        Colors are based on image brightness. They do not show body temperature or add medical findings.
        The analysis uses the original X-ray.
      </p>
    </div>
  );
}

export default ThermalXrayPreview;
