"use client";
import { useEffect, type ReactNode } from "react";
import { useWorkspace } from "@/components/workspace-provider";
import { BlockLoading } from "@/components/page-loading";

/**
 * Around everything that shows, uses or changes the photos of the Brand Hub.
 * They arrive after the rest of the workspace (workspace-provider.tsx); an
 * editor only starts when they are there, so it never works with half a brand.
 */
export function NeedPhotos({ children, loading = <BlockLoading /> }: { children: ReactNode; loading?: ReactNode }) {
  const { imagesPending, needImages, ready } = useWorkspace();
  const wait = !ready || !!imagesPending;
  useEffect(() => {
    if (imagesPending) needImages();
  }, [imagesPending, needImages]);
  return wait ? loading : children;
}
