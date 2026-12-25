import { Circle, Frame, Hand, Image, MousePointer2, Pencil, Pin, RectangleHorizontal, Shapes, Spline, Type } from "@lucide/vue";
import type { Component } from "vue";

/** One icon per tool, so the toolbar and the right-click menus look the same. */
export const TOOL_ICONS: Record<string, Component> = {
  select: MousePointer2,
  text: Type,
  image: Image,
  rect: RectangleHorizontal,
  circle: Circle,
  shape: Shapes,
  frame: Frame,
  pin: Pin,
  string: Spline,
  drawing: Pencil,
  pan: Hand,
};

/** The case board's tools, in the order the toolbar and its menu show them. */
export const BOARD_TOOLS = ["select", "text", "shape", "frame", "pin", "string", "drawing", "pan"];
