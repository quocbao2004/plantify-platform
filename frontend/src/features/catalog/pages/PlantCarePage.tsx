import React from "react";
import { ArrowRight, MessageCircle, Sprout } from "lucide-react";
import { BadgeCommon, LinkCommon } from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { APP_ROUTES, LABELS } from "@/constants";
import {
  CARE_BASICS,
  PLANT_CARE_HERO_IMAGE,
  PLANT_CARE_ISSUES,
  PLANT_CARE_SHORTCUTS,
} from "../constants/plantCare";

const T = LABELS.plantCare;

export const PlantCarePage: React.FC = () => {
  return (
    <div className="space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-surface-200 min-h-[220px] flex items-center">
        <img
          src={PLANT_CARE_HERO_IMAGE}
          alt={LABELS.home.CARE_ALT}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/60 to-black/45"
        />
        <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              {T.EYEBROW}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {T.TITLE}
            </h1>
            <p className="text-sm text-white/85 leading-relaxed">{T.DESCRIPTION}</p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <LinkCommon to={APP_ROUTES.CONSULT_CARE} variant="primary" size="md">
              <MessageCircle className="w-4 h-4" />
              {T.CONSULT_CTA_BTN}
            </LinkCommon>
            <LinkCommon
              to={APP_ROUTES.CATALOG}
              variant="outline"
              size="md"
              className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Sprout className="w-4 h-4" />
              {T.CATALOG_CTA_BTN}
            </LinkCommon>
          </div>
        </div>
      </section>

      {/* 3 Golden Rules */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-surface-900">{T.BASICS_TITLE}</h2>
          <p className="text-xs text-surface-500 mt-1">{T.BASICS_SUBTITLE}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {CARE_BASICS.map(({ id, icon: Icon, title, content }) => (
            <Card key={id} className="h-full">
              <CardHeader className="pb-2">
                <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center mb-2">
                  <Icon className="w-5 h-5" />
                </div>
                <CardTitle className="text-base">{title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-surface-600 leading-relaxed">{content}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Common Plant Issues */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-surface-900">{T.ISSUES_TITLE}</h2>
          <p className="text-xs text-surface-500 mt-1">{T.ISSUES_SUBTITLE}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {PLANT_CARE_ISSUES.map(({ id, icon: Icon, title, sign, action, prevention }) => (
            <Card key={id} className="h-full">
              <CardHeader className="pb-3 border-b border-surface-100">
                <CardTitle className="flex items-center gap-2.5 text-base">
                  <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{title}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2.5 text-sm">
                <div>
                  <span className="font-semibold text-surface-900">{T.SIGN_LABEL}: </span>
                  <span className="text-surface-600">{sign}</span>
                </div>
                <div>
                  <span className="font-semibold text-brand-700">{T.ACTION_LABEL}: </span>
                  <span className="text-surface-700">{action}</span>
                </div>
                <div className="rounded-lg bg-surface-50 border border-surface-100 px-3 py-2 text-xs text-surface-600">
                  <span className="font-semibold text-surface-800">{T.PREVENTION_LABEL}: </span>
                  {prevention}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Quick Filter Shortcuts */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-surface-900">{T.SHORTCUTS_TITLE}</h2>
          <p className="text-xs text-surface-500 mt-1">{T.SHORTCUTS_SUBTITLE}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {PLANT_CARE_SHORTCUTS.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <BadgeCommon variant="success" size="sm">
                    {item.badge}
                  </BadgeCommon>
                  <h3 className="text-base font-semibold text-surface-900">{item.title}</h3>
                  <p className="text-xs text-surface-600">{item.description}</p>
                </div>
                <LinkCommon
                  to={item.to}
                  variant="outline"
                  size="sm"
                  className="shrink-0 self-start sm:self-center"
                >
                  {item.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </LinkCommon>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Consultation CTA */}
      <section className="rounded-2xl border border-surface-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-surface-900">{T.CONSULT_CTA_TITLE}</h3>
          <p className="text-xs text-surface-600">{T.CONSULT_CTA_DESC}</p>
        </div>
        <LinkCommon to={APP_ROUTES.CONSULT_CARE} variant="primary" size="md" className="shrink-0">
          <MessageCircle className="w-4 h-4" />
          {T.CONSULT_CTA_BTN}
        </LinkCommon>
      </section>
    </div>
  );
};
