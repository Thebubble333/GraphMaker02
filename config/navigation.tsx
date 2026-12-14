
import React from 'react';
import { Page } from '../types';
import { 
    Activity, PenTool, Hash, BarChart2, GitMerge, Shapes, Home, LayoutTemplate, ScatterChart, CircleDot, PieChart, Layers, Wrench, Type, Radical, Square, FileCode, Compass
} from 'lucide-react';

export interface NavItem {
    page: Page;
    label: string;
    icon: React.ReactNode;
    description: string;
    colorClass: string; // e.g. "bg-blue-50 text-blue-600"
}

export const NAV_GROUPS = [
    {
        title: "Main",
        items: [
            { 
                page: Page.Home, 
                label: "Home", 
                icon: <Home size={18} />, 
                description: "Dashboard",
                colorClass: "bg-gray-100 text-gray-700"
            }
        ]
    },
    {
        title: "Functions & Geometry",
        items: [
            { 
                page: Page.FunctionGrapher, 
                label: "Function Grapher", 
                icon: <Activity size={18} />, 
                description: "Plot y=f(x) functions with intercepts, stationary points, and custom domains.",
                colorClass: "bg-blue-50 text-blue-600"
            },
            { 
                page: Page.InequalityGrapher, 
                label: "Inequality Grapher", 
                icon: <PenTool size={18} />, 
                description: "Shade regions for inequalities like y < 2x + 1 or linear programming.",
                colorClass: "bg-purple-50 text-purple-600"
            },
            { 
                page: Page.NumberLine, 
                label: "Number Line", 
                icon: <Hash size={18} />, 
                description: "Visualize intervals, inequalities, and sets on a single axis.",
                colorClass: "bg-green-50 text-green-600"
            },
            { 
                page: Page.ShapeBuilder, 
                label: "Shape Builder", 
                icon: <Shapes size={18} />, 
                description: "Construct 2D polygons, composite figures, and 3D perspective shapes.",
                colorClass: "bg-pink-50 text-pink-600"
            },
            {
                page: Page.NetworkGrapher,
                label: "Network Grapher",
                icon: <GitMerge size={18} />,
                description: "Create regular and activity networks with manual drawing and adjacency matrix support.",
                colorClass: "bg-indigo-50 text-indigo-600"
            }
        ]
    },
    {
        title: "Statistics",
        items: [
            { 
                page: Page.VennDiagrams, 
                label: "Venn Diagrams", 
                icon: <CircleDot size={18} />, 
                description: "Create circular or rectangular 1, 2, and 3-set Venn diagrams with set shading and solvers.",
                colorClass: "bg-gray-100 text-gray-800"
            },
            { 
                page: Page.TreeDiagrams, 
                label: "Tree Diagrams", 
                icon: <GitMerge size={18} className="rotate-90" />, 
                description: "Create probability tree diagrams with custom outcomes and calculations.",
                colorClass: "bg-indigo-50 text-indigo-600"
            },
            { 
                page: Page.SegmentedBars, 
                label: "Segmented Bars", 
                icon: <Layers size={18} />, 
                description: "Create stacked bar charts with patterns and comparison features.",
                colorClass: "bg-cyan-50 text-cyan-600"
            },
            { 
                page: Page.BarCharts, 
                label: "Bar Charts", 
                icon: <BarChart2 size={18} />, 
                description: "Create standard bar charts with customizable spacing.",
                colorClass: "bg-cyan-50 text-cyan-600"
            },
            { 
                page: Page.PieCharts, 
                label: "Pie Charts", 
                icon: <PieChart size={18} />, 
                description: "Create standard or donut charts with exploded slices and smart labeling.",
                colorClass: "bg-amber-50 text-amber-600"
            },
            { 
                page: Page.BoxPlots, 
                label: "Box Plots", 
                icon: <BarChart2 size={18} className="rotate-90" />, 
                description: "Compare data distributions with standard box-and-whisker plots.",
                colorClass: "bg-orange-50 text-orange-600"
            },
            { 
                page: Page.DotPlots, 
                label: "Dot Plots", 
                icon: <CircleDot size={18} />, 
                description: "Create dot plots from raw or frequency data.",
                colorClass: "bg-teal-50 text-teal-600"
            },
            { 
                page: Page.Histograms, 
                label: "Histograms", 
                icon: <BarChart2 size={18} />, 
                description: "Visualize frequency distributions with customizable bins.",
                colorClass: "bg-red-50 text-red-600"
            },
            { 
                page: Page.ScatterPlots, 
                label: "Scatter Plots", 
                icon: <ScatterChart size={18} />, 
                description: "Plot data points, regression lines, and residuals.",
                colorClass: "bg-teal-50 text-teal-600"
            },
            { 
                page: Page.StemAndLeaf, 
                label: "Stem & Leaf", 
                icon: <GitMerge size={18} className="rotate-90" />, 
                description: "Organize data into stems and leaves, including back-to-back plots.",
                colorClass: "bg-indigo-50 text-indigo-600"
            },
            { 
                page: Page.VisualQuartiles, 
                label: "Visual Quartiles", 
                icon: <CircleDot size={18} />, 
                description: "Visualize Q1, Median, and Q3 location with circles and lines.",
                colorClass: "bg-rose-50 text-rose-600"
            },
            {
                page: Page.FrequencyTables,
                label: "Frequency Tables",
                icon: <LayoutTemplate size={18} />,
                description: "Construct frequency tables with tally marks.",
                colorClass: "bg-cyan-50 text-cyan-600"
            }
        ]
    },
    {
        title: "Exams & Layout",
        items: [
            {
                page: Page.BoxBuilder,
                label: "Box Builder",
                icon: <Square size={18} />,
                description: "Create fill-in-the-blank equations, matrices, and amortization tables.",
                colorClass: "bg-slate-50 text-slate-600"
            }
        ]
    },
    {
        title: "Drafting & Testing",
        items: [
            {
                page: Page.NormalDistributions,
                label: "Normal Distributions",
                icon: <Activity size={18} />,
                description: "In testing — bell curves with 68–95–99.7% rule bands, probability shading, and Type I / II hypothesis test errors.",
                colorClass: "bg-amber-50 text-amber-700"
            },
            {
                page: Page.UnitCircle,
                label: "Unit Circle",
                icon: <Compass size={18} />,
                description: "In testing — customizable unit circles with ASTC/CAST quadrants, exact surds, reference triangles, projections, and spiral arcs.",
                colorClass: "bg-amber-50 text-amber-700"
            }
        ]
    },
    {
        title: "Developer",
        items: [
            {
                page: Page.DeveloperCalibration,
                label: "Global Calibration",
                icon: <Wrench size={18} />,
                description: "Fine-tune global defaults, margins, and rendering constants.",
                colorClass: "bg-gray-800 text-white"
            },
            {
                page: Page.TextCalibration,
                label: "Text Rendering Tuning",
                icon: <Type size={18} />,
                description: "Pixel-perfect calibration for mathematical typesetting.",
                colorClass: "bg-gray-800 text-white"
            },
            {
                page: Page.SurdTuning,
                label: "Surd Generator",
                icon: <Radical size={18} />,
                description: "Fine-tune Bézier curves for the square root symbol.",
                colorClass: "bg-gray-800 text-white"
            },
            {
                page: Page.BracketTuning,
                label: "Bracket Tester",
                icon: <Type size={18} />,
                description: "Test Bézier curves for brackets.",
                colorClass: "bg-gray-800 text-white"
            },
            {
                page: Page.PlotterTuning,
                label: "Plotter Engine Tuning",
                icon: <Activity size={18} />,
                description: "Diagnose and tune function plotting engines.",
                colorClass: "bg-gray-800 text-white"
            },
            {
                page: Page.ExportTest,
                label: "Image Export Test",
                icon: <FileCode size={18} />,
                description: "Diagnostic page for testing PNG and SVG image exports.",
                colorClass: "bg-gray-800 text-white"
            }
        ]
    }
];

export const getPageMetadata = (page: Page): NavItem | undefined => {
    for (const group of NAV_GROUPS) {
        const item = group.items.find(i => i.page === page);
        if (item) return item;
    }
    return undefined;
};
