import {
  DitheringShapes,
  DitheringTypes,
  ShaderFitOptions,
  ShaderMount,
  ditheringFragmentShader,
  getShaderColorFromString,
} from "https://esm.sh/@paper-design/shaders";

// Exact Radix Colors Gray pairs tuned for our Light & Dark themes
const PALETTES = {
  light: {
    back: "#FCFCFC",  // Radix Gray Light 1 (Canvas)
    front: "#D9D9D9", // Radix Gray Light 6 (Visible dither grain)
  },
  dark: {
    back: "#111111",  // Radix Gray Dark 1 (Canvas)
    front: "#313131", // Radix Gray Dark 5 (Visible dither grain)
  },
};

function getThemeUniforms(isDark) {
  const palette = isDark ? PALETTES.dark : PALETTES.light;
  return {
    u_colorBack: getShaderColorFromString(palette.back),
    u_colorFront: getShaderColorFromString(palette.front),
  };
}

function isDarkTheme() {
  return document.documentElement.dataset.theme === "dark";
}

function initBackground() {
  const container = document.getElementById("bg-shader");
  if (!container) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const uniforms = {
    ...getThemeUniforms(isDarkTheme()),
    u_shape: DitheringShapes.warp,
    u_type: DitheringTypes["4x4"],
    u_pxSize: 2,
    u_fit: ShaderFitOptions.cover,
    u_scale: 1.15,
    u_rotation: 0,
    u_offsetX: 0,
    u_offsetY: 0,
    u_originX: 0.5,
    u_originY: 0.5,
    u_worldWidth: 0,
    u_worldHeight: 0,
  };

  const baseSpeed = 0.45;
  const speed = reducedMotion.matches ? 0 : baseSpeed;

  try {
    const mount = new ShaderMount(
      container,
      ditheringFragmentShader,
      uniforms,
      undefined,
      speed,
    );

    window.addEventListener("themechange", (e) => {
      const dark = e?.detail?.theme === "dark" || isDarkTheme();
      mount.setUniforms(getThemeUniforms(dark));
    });

    reducedMotion.addEventListener("change", (e) => {
      mount.setSpeed(e.matches ? 0 : baseSpeed);
    });
  } catch (err) {
    console.warn("Paper shader background failed to initialize:", err);
  }
}

initBackground();
