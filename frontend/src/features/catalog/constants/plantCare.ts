import { AlertTriangle, Bug, Droplets, Flame, Leaf, ShieldAlert, Sun } from "lucide-react";
import { APP_ROUTES, LABELS } from "@/constants";

export const PLANT_CARE_HERO_IMAGE = "/images/home/plant-care.webp";

export const CARE_BASICS = [
  {
    id: "light",
    icon: Sun,
    title: LABELS.home.TIP_LIGHT_TITLE,
    content: LABELS.home.TIP_LIGHT_CONTENT,
  },
  {
    id: "water",
    icon: Droplets,
    title: LABELS.home.TIP_WATER_TITLE,
    content: LABELS.home.TIP_WATER_CONTENT,
  },
  {
    id: "leaf",
    icon: Leaf,
    title: LABELS.home.TIP_LEAF_TITLE,
    content: LABELS.home.TIP_LEAF_CONTENT,
  },
] as const;

export const PLANT_CARE_ISSUES = [
  {
    id: "yellow-leaf",
    icon: AlertTriangle,
    title: LABELS.plantCare.ISSUE_YELLOW_LEAF_TITLE,
    sign: LABELS.plantCare.ISSUE_YELLOW_LEAF_SIGN,
    action: LABELS.plantCare.ISSUE_YELLOW_LEAF_ACTION,
    prevention: LABELS.plantCare.ISSUE_YELLOW_LEAF_PREVENTION,
  },
  {
    id: "root-rot",
    icon: ShieldAlert,
    title: LABELS.plantCare.ISSUE_ROOT_ROT_TITLE,
    sign: LABELS.plantCare.ISSUE_ROOT_ROT_SIGN,
    action: LABELS.plantCare.ISSUE_ROOT_ROT_ACTION,
    prevention: LABELS.plantCare.ISSUE_ROOT_ROT_PREVENTION,
  },
  {
    id: "leaf-burn",
    icon: Flame,
    title: LABELS.plantCare.ISSUE_LEAF_BURN_TITLE,
    sign: LABELS.plantCare.ISSUE_LEAF_BURN_SIGN,
    action: LABELS.plantCare.ISSUE_LEAF_BURN_ACTION,
    prevention: LABELS.plantCare.ISSUE_LEAF_BURN_PREVENTION,
  },
  {
    id: "pest",
    icon: Bug,
    title: LABELS.plantCare.ISSUE_PEST_TITLE,
    sign: LABELS.plantCare.ISSUE_PEST_SIGN,
    action: LABELS.plantCare.ISSUE_PEST_ACTION,
    prevention: LABELS.plantCare.ISSUE_PEST_PREVENTION,
  },
] as const;

export const PLANT_CARE_SHORTCUTS = [
  {
    id: "easy",
    badge: LABELS.plantCare.SHORTCUT_EASY_BADGE,
    title: LABELS.plantCare.SHORTCUT_EASY_TITLE,
    description: LABELS.plantCare.SHORTCUT_EASY_DESC,
    cta: LABELS.plantCare.SHORTCUT_EASY_CTA,
    to: APP_ROUTES.CATALOG_EASY_CARE,
  },
  {
    id: "low-light",
    badge: LABELS.plantCare.SHORTCUT_LOW_LIGHT_BADGE,
    title: LABELS.plantCare.SHORTCUT_LOW_LIGHT_TITLE,
    description: LABELS.plantCare.SHORTCUT_LOW_LIGHT_DESC,
    cta: LABELS.plantCare.SHORTCUT_LOW_LIGHT_CTA,
    to: APP_ROUTES.CATALOG_LOW_LIGHT,
  },
] as const;
