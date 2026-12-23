import React from "react";
import { RouterProvider } from "react-router-dom";
import { QueryProvider } from "./QueryProvider";
import { router } from "../router";
import { ToastCommon } from "@/components/common/ToastCommon";
import { DemoClockBar } from "@/features/demo/components/DemoClockBar";

export const AppProviders: React.FC = () => {
  return (
    <QueryProvider>
      <RouterProvider router={router} />
      <ToastCommon />
      <DemoClockBar />
    </QueryProvider>
  );
};
