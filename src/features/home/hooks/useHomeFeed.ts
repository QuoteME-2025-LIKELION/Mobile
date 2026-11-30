import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { BackHandler } from "react-native";
import { createDatedHomeResource, homeResource } from "../stores/homeResource";
import { useHomeData } from "../stores/useHomeData";
export function useHomeFeed(feedDate?: string) {
  const [resource] = useState(() =>
    feedDate ? createDatedHomeResource(feedDate) : homeResource
  );
  const state = useHomeData(resource);
  useEffect(() => {
    if (resource === homeResource) return;
    return resource.reset;
  }, [resource]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void resource.load();
    }, [resource])
  );
  const closeMenus = () => {
    setFilterOpen(false);
    setTagMenuOpen(false);
  };
  useEffect(() => {
    if (!filterOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setFilterOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [filterOpen]);
  return {
    status: state.status,
    date: state.date,
    profile: state.data?.profile ?? null,
    myQuote: state.data?.myQuote ?? null,
    items: state.data?.items ?? [],
    groups: state.data?.groups ?? [],
    selectedGroupId: state.groupId,
    hasUnreadNotifications: (state.data?.unreadCount ?? 0) > 0,
    drawerOpen,
    tagMenuOpen,
    setTagMenuOpen,
    filterOpen,
    closeMenus,
    retry: () => {
      void resource.load();
    },
    openArchive: () => {
      closeMenus();
      router.push("/archive");
    },
    openNotifications: () => {
      closeMenus();
      router.push({
        pathname: "/notification",
        params: { written: state.data?.myQuote ? "1" : "0" },
      });
    },
    openDrawer: () => {
      closeMenus();
      setDrawerOpen(true);
    },
    closeDrawer: () => setDrawerOpen(false),
    closeFilter: () => setFilterOpen(false),
    closeTags: () => setTagMenuOpen(false),
    toggleFilter: () => {
      setTagMenuOpen(false);
      setFilterOpen((value) => !value);
    },
    selectGroup: (id: number | null) => {
      closeMenus();
      void resource.load(id);
    },
  };
}
