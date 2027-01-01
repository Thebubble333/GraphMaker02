/*
 * -----------------------------------------------------------------------------
 * AI_READ_ONLY_FILE: DO NOT EDIT WITHOUT EXPRESS PERMISSION
 * This file contains the logic for high-DPI image export.
 * -----------------------------------------------------------------------------
 */

import { addDpiToPng } from './pngUtils';
import { getAutoCropBox } from './graphCropper';

/**
 * Helper to convert standard physical font sizes (pt) into SVG dimensionless user units.
 * 
 * @param pt The desired font size in points (e.g. 11 for standard 11pt font)
 * @param svgUnitsPerCm The number of SVG viewBox units that represent 1 cm in the graph. 
 *                      (e.g. if a graph represents 10cm using 1000 SVG units, this is 100).
 * @returns The size to use for fontSize properties in the layout engine and SVG text.
 */
export const ptToSvgUnits = (pt: number, svgUnitsPerCm: number = 37.8): number => {
    // 1 inch = 2.54 cm
    // 1 point = 1/72 inch = 2.54/72 cm = 0.0352777 cm
    // SVG units = cm * svgUnitsPerCm
    return pt * (2.54 / 72) * svgUnitsPerCm;
};

export const EXPORT_SETTINGS_EVENT = 'graphmaker-export-settings-change';
const TRANSPARENT_PNG_KEY = 'graphmaker_export_transparent_png';

export const getExportTransparentPng = (): boolean => {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(TRANSPARENT_PNG_KEY) === 'true';
    } catch {
        return false;
    }
};

export const setExportTransparentPng = (value: boolean): void => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(TRANSPARENT_PNG_KEY, value ? 'true' : 'false');
    } catch {
        // Ignore storage write failures (private browsing / quota)
    }
    window.dispatchEvent(new CustomEvent(EXPORT_SETTINGS_EVENT, { detail: { transparentBg: value } }));
};

const isWhiteColor = (val: string | null | undefined): boolean => {
    if (!val) return false;
    const norm = val.trim().toLowerCase().replace(/\s+/g, '');
    return norm === 'white' || norm === '#fff' || norm === '#ffffff' || norm === 'rgb(255,255,255)';
};

const stripRootWhiteBackground = (clone: SVGSVGElement): void => {
    if (isWhiteColor(clone.style?.background)) clone.style.background = 'transparent';
    if (isWhiteColor(clone.style?.backgroundColor)) clone.style.backgroundColor = 'transparent';

    const directChildren = Array.from(clone.children);
    for (const child of directChildren) {
        if (child.tagName.toLowerCase() !== 'rect') continue;
        const fill = child.getAttribute('fill') || (child as HTMLElement).style?.fill;
        const stroke = child.getAttribute('stroke') || (child as HTMLElement).style?.stroke;
        if (isWhiteColor(fill) && (!stroke || stroke === 'none')) {
            const x = parseFloat(child.getAttribute('x') || '0');
            const y = parseFloat(child.getAttribute('y') || '0');
            const w = child.getAttribute('width');
            const h = child.getAttribute('height');
            if ((x === 0 && y === 0) && (w === '100%' || h === '100%' || (parseFloat(w || '0') > 0 && parseFloat(h || '0') > 0))) {
                child.remove();
            }
        }
    }
};

export const generateGraphImage = (
    svgId: string, 
    engineWidth: number, 
    engineHeight: number, 
    targetCmWidth: number,
    strictMode: boolean = false,
    cropPadding: number = 20,
    dpi: number = 300,
    transparentBg?: boolean
): Promise<{blob: Blob, widthCm: number, heightCm: number} | null> => {
    const useTransparent = transparentBg ?? getExportTransparentPng();

    return new Promise((resolve) => {
        const svgElement = document.getElementById(svgId) as unknown as SVGSVGElement;
        if (!svgElement) {
            resolve(null);
            return;
        }

        // 1. Calculate Auto-Crop area or use current viewBox
        const currentViewBox = svgElement.getAttribute('viewBox');
        let crop = { x: 0, y: 0, width: engineWidth, height: engineHeight };
        
        if (currentViewBox) {
            const parts = currentViewBox.split(/[\s,]+/).map(Number);
            if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
                crop = { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
            }
        } else {
            crop = getAutoCropBox(svgId, engineWidth, engineHeight, strictMode, cropPadding);
        }

        if (!Number.isFinite(crop.width) || !Number.isFinite(crop.height) || crop.width <= 0 || crop.height <= 0) {
            resolve(null);
            return;
        }

        // 2. Clone the node to modify attributes for serialization
        const clone = svgElement.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('viewBox', `${crop.x} ${crop.y} ${crop.width} ${crop.height}`);
        clone.setAttribute('width', `${crop.width}`);
        clone.setAttribute('height', `${crop.height}`);
        clone.style.overflow = 'visible';

        if (useTransparent) {
            stripRootWhiteBackground(clone);
        }

        // Clean up zero-length paths that might render as stray dots in some viewers (like MS Word)
        const paths = clone.querySelectorAll('path');
        paths.forEach(p => {
            const d = p.getAttribute('d');
            if (!d || d.trim() === '') {
                p.remove();
                return;
            }
            // Catch "M x y", "M x y Z", "M x y L x y", "M x y L x y Z"
            const isZeroLength = /^[Mm]\s*([\d.-]+)[,\s]+([\d.-]+)\s*(?:[Ll]\s*\1[,\s]+\2\s*)?[Zz]?\s*$/.test(d.trim());
            if (isZeroLength) {
                p.remove();
            }
        });

        // Remove hit areas (elements with transparent fill or stroke) which render as black in MS Word
        const allElements = clone.querySelectorAll('*');
        allElements.forEach(el => {
            const fill = el.getAttribute('fill') || (el as HTMLElement).style?.fill;
            const stroke = el.getAttribute('stroke') || (el as HTMLElement).style?.stroke;
            if (fill === 'transparent' || stroke === 'transparent') {
                el.remove();
            }
        });

        // 3. Setup Canvas for High DPI Export
        const TARGET_DPI = dpi;
        const requiredWidthPx = Math.max(1, Math.round((targetCmWidth / 2.54) * TARGET_DPI));
        const scale = requiredWidthPx / crop.width;
        const requiredHeightPx = Math.max(1, Math.round(crop.height * scale));
        const targetCmHeight = (crop.height / crop.width) * targetCmWidth;

        const canvas = document.createElement('canvas');
        canvas.width = requiredWidthPx;
        canvas.height = requiredHeightPx;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            resolve(null);
            return;
        }
        
        if (!useTransparent) {
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        
        const serializer = new XMLSerializer();
        const source = serializer.serializeToString(clone);
        
        const img = new Image();
        const svgBlob = new Blob([source], {type: 'image/svg+xml;charset=utf-8'});
        const url = URL.createObjectURL(svgBlob);
        let settled = false;
        const finish = (val: {blob: Blob, widthCm: number, heightCm: number} | null) => {
            if (settled) return;
            settled = true;
            URL.revokeObjectURL(url);
            resolve(val);
        };
        
        img.onload = () => {
            try {
                ctx.drawImage(img, 0, 0, requiredWidthPx, requiredHeightPx);
                canvas.toBlob(async (blob) => {
                    if (!blob) {
                        finish(null);
                        return;
                    }
                    try {
                        const enrichedBlob = await addDpiToPng(blob, TARGET_DPI);
                        finish({ blob: enrichedBlob, widthCm: targetCmWidth, heightCm: targetCmHeight });
                    } catch (err) {
                        console.error('Failed to add DPI metadata to PNG:', err);
                        finish({ blob, widthCm: targetCmWidth, heightCm: targetCmHeight });
                    }
                }, 'image/png');
            } catch (err) {
                console.error('Failed to rasterize SVG to PNG:', err);
                finish(null);
            }
        };

        img.onerror = (err) => {
            console.error('Failed to load serialized SVG image for PNG export:', err);
            finish(null);
        };
        
        img.src = url;
    });
};

export const copyImageToClipboard = async (blob: Blob, cmWidth: number, cmHeight: number) => {
    // Browsers often strip DPI metadata when creating a ClipboardItem for 'image/png'.
    // To ensure Microsoft Word and other rich text editors paste with the correct physical size,
    // we also provide a 'text/html' representation with embedded CSS dimensions.
    
    // CSS pixels are strictly 96 pixels per inch.
    const cssWidth = Math.round((cmWidth / 2.54) * 96);
    const cssHeight = Math.round((cmHeight / 2.54) * 96);

    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });

    const htmlString = `<img src="${dataUrl}" width="${cssWidth}" height="${cssHeight}" style="width: ${cmWidth}cm; height: ${cmHeight}cm;" />`;
    const htmlBlob = new Blob([htmlString], { type: 'text/html' });

    const item = new ClipboardItem({
        'image/png': blob,
        'text/html': htmlBlob
    });
    
    await navigator.clipboard.write([item]);
};

export const downloadSVG = (svgId: string, filename: string = 'graph.svg', targetCmWidth?: number, targetCmHeight?: number) => {
    const svg = document.getElementById(svgId);
    if (!svg) return;

    const clone = svg.cloneNode(true) as SVGSVGElement;

    // Ensure viewBox exists and derive physical height when only width is passed
    let viewBoxW = 0;
    let viewBoxH = 0;
    const vbAttr = clone.getAttribute('viewBox');
    if (vbAttr) {
        const parts = vbAttr.split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
            viewBoxW = parts[2];
            viewBoxH = parts[3];
        }
    } else {
        const wAttr = parseFloat(clone.getAttribute('width') || '');
        const hAttr = parseFloat(clone.getAttribute('height') || '');
        if (Number.isFinite(wAttr) && Number.isFinite(hAttr) && wAttr > 0 && hAttr > 0) {
            clone.setAttribute('viewBox', `0 0 ${wAttr} ${hAttr}`);
            viewBoxW = wAttr;
            viewBoxH = hAttr;
        }
    }
    
    // Explicitly add physical dimensions if requested
    if (targetCmWidth && Number.isFinite(targetCmWidth) && targetCmWidth > 0) {
        clone.setAttribute('width', `${Number(targetCmWidth.toFixed(3))}cm`);
        const derivedHeight =
            targetCmHeight && Number.isFinite(targetCmHeight) && targetCmHeight > 0
                ? targetCmHeight
                : viewBoxW > 0 && viewBoxH > 0
                ? (viewBoxH / viewBoxW) * targetCmWidth
                : undefined;
        if (derivedHeight) {
            clone.setAttribute('height', `${Number(derivedHeight.toFixed(3))}cm`);
        }
    } else if (targetCmHeight && Number.isFinite(targetCmHeight) && targetCmHeight > 0) {
        clone.setAttribute('height', `${Number(targetCmHeight.toFixed(3))}cm`);
    }

    // Clean up zero-length paths that might render as stray dots in some viewers (like MS Word)
    const paths = clone.querySelectorAll('path');
    paths.forEach(p => {
        const d = p.getAttribute('d');
        if (!d || d.trim() === '') {
            p.remove();
            return;
        }
        // Catch "M x y", "M x y Z", "M x y L x y", "M x y L x y Z"
        const isZeroLength = /^[Mm]\s*([\d.-]+)[,\s]+([\d.-]+)\s*(?:[Ll]\s*\1[,\s]+\2\s*)?[Zz]?\s*$/.test(d.trim());
        if (isZeroLength) {
            p.remove();
        }
    });

    // Remove hit areas (elements with transparent fill or stroke) which render as black in MS Word
    const allElements = clone.querySelectorAll('*');
    allElements.forEach(el => {
        const fill = el.getAttribute('fill') || (el as HTMLElement).style?.fill;
        const stroke = el.getAttribute('stroke') || (el as HTMLElement).style?.stroke;
        if (fill === 'transparent' || stroke === 'transparent') {
            el.remove();
        }
    });

    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(clone);

    if (!source.match(/^<svg[^>]+xmlns="http\:\/\/www\.w3\.org\/2000\/svg"/)) {
        source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!source.match(/^<svg[^>]+xmlns:xlink/)) {
        source = source.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    }

    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};