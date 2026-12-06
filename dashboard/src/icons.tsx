import {
  RiBookOpenLine,
  RiChat3Line,
  RiCloseLine,
  RiCoinsLine,
  RiCpuLine,
  RiKanbanView2,
  RiLightbulbLine,
  RiLineChartLine,
  RiMenuLine,
  RiRobot2Line,
  RiSearchLine,
  RiShieldCheckLine,
} from "@remixicon/react";
import type { ComponentType } from "react";
import type { ViewId } from "./nav";

type IconComponent = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;

/** One Remix line icon per view, as BoardUI draws its navigation. */
export const ICONS: Record<ViewId | "menu" | "close", IconComponent> = {
  intro: RiLightbulbLine,
  roi: RiCoinsLine,
  assistant: RiChat3Line,
  queue: RiKanbanView2,
  evaluation: RiLineChartLine,
  models: RiCpuLine,
  how: RiRobot2Line,
  retrieval: RiSearchLine,
  knowledge: RiBookOpenLine,
  safety: RiShieldCheckLine,
  menu: RiMenuLine,
  close: RiCloseLine,
};

export function Icon({ name }: Readonly<{ name: ViewId | "menu" | "close" }>) {
  const Glyph = ICONS[name];
  return <Glyph className="icon" aria-hidden="true" />;
}
