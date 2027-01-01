
/*
 * -----------------------------------------------------------------------------
 * AI_READ_ONLY_FILE: DO NOT EDIT WITHOUT EXPRESS PERMISSION
 * This file contains logic to measure the actual visual extent of the graph.
 * -----------------------------------------------------------------------------
 */

export interface CropBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export const getAutoCropBox = (svgId: string, engineWidth: number, engineHeight: number, strictMode: boolean = false, padding: number = 20): CropBox => {
    const svg = document.getElementById(svgId) as unknown as SVGSVGElement;
    if (!svg) return { x: 0, y: 0, width: engineWidth, height: engineHeight };

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let found = false;

    // Layers to measure. Note: UI layers or selection highlights should be excluded by not listing them here.
    const layersToMeasure = [
        '.image-layer',
        '.axis-layer',
        '.axis-labels-layer',
        '.arrows-layer',
        '.features-layer',
        '.points-layer',
        '.data-layer', // General purpose layer (FunctionGrapher, etc)
        '.box-content-layer .graph-content', // Specific for BoxBuilder to exclude hit rects
        '.custom-x-axis-layer',
        '.inequality-fill-layer',
        '.inequality-stroke-layer',
        '.vertices-layer',
        '.category-labels-layer',
        '.legend-layer',
        '.title-layer',
        '.companion-table-layer', // Venn two-way companion table
        '.quartiles-layer' // Dot Plot quartile highlights & labels
    ];

    // Get the global SVG matrix to map screen coordinates back to SVG user units
    const svgMatrix = svg.getScreenCTM();
    if (!svgMatrix) return { x: 0, y: 0, width: engineWidth, height: engineHeight };
    const inverseMatrix = svgMatrix.inverse();

    // Helper point for matrix transformations
    const pt = svg.createSVGPoint();

    // Resolve rectangular clip-path bounds from ancestor elements inside the SVG
    const clipPathsById = new Map<string, CropBox>();
    svg.querySelectorAll('clipPath').forEach(cp => {
        if (!cp.id) return;
        const rectEl = cp.querySelector('rect');
        if (!rectEl) return;
        const x = Number(rectEl.getAttribute('x') ?? 0);
        const y = Number(rectEl.getAttribute('y') ?? 0);
        const width = Number(rectEl.getAttribute('width') ?? 0);
        const height = Number(rectEl.getAttribute('height') ?? 0);
        if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
            clipPathsById.set(cp.id, { x, y, width, height });
        }
    });

    const getAncestorClipRect = (el: Element): CropBox | null => {
        let clip: CropBox | null = null;
        let curr: Element | null = el;
        while (curr && curr !== svg) {
            const attr = curr.getAttribute('clip-path') || (curr as HTMLElement).style?.clipPath || '';
            const match = attr.match(/url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/);
            if (match) {
                const box = clipPathsById.get(match[1]);
                if (box) {
                    if (!clip) {
                        clip = { ...box };
                    } else {
                        const x1 = Math.max(clip.x, box.x);
                        const y1 = Math.max(clip.y, box.y);
                        const x2 = Math.min(clip.x + clip.width, box.x + box.width);
                        const y2 = Math.min(clip.y + clip.height, box.y + box.height);
                        clip = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
                    }
                }
            }
            curr = curr.parentElement;
        }
        return clip;
    };

    layersToMeasure.forEach(selector => {
        const elements = svg.querySelectorAll(selector);
        elements.forEach(el => {
            const g = el as SVGGraphicsElement;
            // use getBoundingClientRect to capture visual bounds after all transforms
            const rect = g.getBoundingClientRect();
            
            if (rect.width === 0 || rect.height === 0) return;

            let elMinX = Infinity;
            let elMinY = Infinity;
            let elMaxX = -Infinity;
            let elMaxY = -Infinity;

            // Map the 4 corners of the client rect back to SVG space
            const corners = [
                { x: rect.left, y: rect.top },
                { x: rect.right, y: rect.top },
                { x: rect.right, y: rect.bottom },
                { x: rect.left, y: rect.bottom }
            ];

            corners.forEach(c => {
                pt.x = c.x;
                pt.y = c.y;
                const svgPt = pt.matrixTransform(inverseMatrix);
                
                if (svgPt.x < elMinX) elMinX = svgPt.x;
                if (svgPt.x > elMaxX) elMaxX = svgPt.x;
                if (svgPt.y < elMinY) elMinY = svgPt.y;
                if (svgPt.y > elMaxY) elMaxY = svgPt.y;
            });

            const clip = getAncestorClipRect(el);
            if (clip) {
                elMinX = Math.max(elMinX, clip.x);
                elMinY = Math.max(elMinY, clip.y);
                elMaxX = Math.min(elMaxX, clip.x + clip.width);
                elMaxY = Math.min(elMaxY, clip.y + clip.height);
                if (elMaxX <= elMinX || elMaxY <= elMinY) return;
            }

            if (elMinX < minX) minX = elMinX;
            if (elMaxX > maxX) maxX = elMaxX;
            if (elMinY < minY) minY = elMinY;
            if (elMaxY > maxY) maxY = elMaxY;
            
            found = true;
        });
    });

    if (strictMode && !found) {
        return { x: 0, y: 0, width: engineWidth, height: engineHeight };
    }
    
    if (!found) {
         // Fallback to full size if nothing detected in non-strict mode
         minX = 0; minY = 0; maxX = engineWidth; maxY = engineHeight;
    }

    return {
        x: Number((minX - padding).toFixed(2)),
        y: Number((minY - padding).toFixed(2)),
        width: Number(((maxX - minX) + padding * 2).toFixed(2)),
        height: Number(((maxY - minY) + padding * 2).toFixed(2))
    };
};
