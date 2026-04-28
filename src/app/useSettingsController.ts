import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useEffect, useState } from "react";

import {
  clearLeetcodeAuth,
  clearImportCaches,
  evaluateFsrsParameters,
  exportDatabaseBackup,
  getLeetcodeAuthStatus,
  openLeetcodeAuthWindow,
  optimizeFsrsParameters,
  resetFsrsParameters,
  restoreDatabaseBackup,
  updateSettings,
} from "@/api";
import type {
  AppSettings,
  FsrsStatus,
  LeetcodeAuthStatus,
  UpdateSettingsInput,
} from "@/types";
import { asErrorMessage } from "@/utils/errors";
import { describeFsrsMetric } from "@/utils/fsrs";

interface SettingsControllerOptions {
  settingsForm: UpdateSettingsInput;
  fsrsStatus: FsrsStatus | null;
  isSettingsActive: boolean;
  databasePath: string;
  refreshOverview: () => Promise<void>;
  setSettings: Dispatch<SetStateAction<AppSettings | null>>;
  setSettingsForm: Dispatch<SetStateAction<UpdateSettingsInput>>;
  setFsrsStatus: Dispatch<SetStateAction<FsrsStatus | null>>;
  setErrorMessage: (value: string | null) => void;
  setNotice: (value: string | null) => void;
  onImportCachesCleared: () => void;
}

export function useSettingsController({
  settingsForm,
  fsrsStatus,
  isSettingsActive,
  databasePath,
  refreshOverview,
  setSettings,
  setSettingsForm,
  setFsrsStatus,
  setErrorMessage,
  setNotice,
  onImportCachesCleared,
}: SettingsControllerOptions) {
  const [optimizingFsrs, setOptimizingFsrs] = useState(false);
  const [evaluatingFsrs, setEvaluatingFsrs] = useState(false);
  const [resettingFsrs, setResettingFsrs] = useState(false);
  const [leetcodeAuthStatus, setLeetcodeAuthStatus] =
    useState<LeetcodeAuthStatus | null>(null);
  const [checkingLeetcodeAuth, setCheckingLeetcodeAuth] = useState(false);
  const [openingLeetcodeAuth, setOpeningLeetcodeAuth] = useState(false);
  const [clearingLeetcodeAuth, setClearingLeetcodeAuth] = useState(false);

  useEffect(() => {
    if (!isSettingsActive || leetcodeAuthStatus !== null || checkingLeetcodeAuth) {
      return;
    }

    void refreshLeetcodeAuthStatus();
  }, [checkingLeetcodeAuth, isSettingsActive, leetcodeAuthStatus]);

  async function refreshLeetcodeAuthStatus(showNotice = false) {
    setErrorMessage(null);
    setCheckingLeetcodeAuth(true);
    try {
      const status = await getLeetcodeAuthStatus();
      setLeetcodeAuthStatus(status);
      if (showNotice) {
        setNotice(
          status.authorized
            ? `已确认 LeetCode 授权：${status.username ?? status.userSlug ?? "当前账号"}。`
            : "当前还未完成 LeetCode 网页授权。",
        );
      }
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setCheckingLeetcodeAuth(false);
    }
  }

  async function handleOpenLeetcodeAuthWindow() {
    setErrorMessage(null);
    setOpeningLeetcodeAuth(true);
    try {
      await openLeetcodeAuthWindow();
      setNotice("已打开 LeetCode 登录窗口。登录完成后，可回到设置界面刷新授权状态。");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setOpeningLeetcodeAuth(false);
    }
  }

  async function handleClearLeetcodeAuth() {
    setErrorMessage(null);
    setClearingLeetcodeAuth(true);
    try {
      const status = await clearLeetcodeAuth();
      setLeetcodeAuthStatus(status);
      setNotice("LeetCode 授权已解除。");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setClearingLeetcodeAuth(false);
    }
  }

  async function handleSettingsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      const updated = await updateSettings(settingsForm);
      setSettings(updated);
      setSettingsForm(updated);
      setNotice("设置已保存。新的新卡上限、复习上限和初学间隔会立即生效。");
      await refreshOverview();
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleExportDatabaseBackup() {
    setErrorMessage(null);
    try {
      const backupPath = await exportDatabaseBackup();
      setNotice(`数据库备份已导出到：${backupPath}`);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleRestoreDatabaseBackup(backupPath: string) {
    setErrorMessage(null);
    try {
      await restoreDatabaseBackup(backupPath);
      await refreshOverview();
      setNotice(`已从备份恢复数据库：${backupPath}`);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleClearImportCaches() {
    setErrorMessage(null);
    try {
      const result = await clearImportCaches();
      onImportCachesCleared();
      setNotice(
        `已清空导入缓存：题单 ${result.collections} 条、题目列表 ${result.problems} 条、题面详情 ${result.details} 条。`,
      );
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    }
  }

  async function handleOptimizeFsrsParameters() {
    setErrorMessage(null);
    setOptimizingFsrs(true);
    try {
      const result = await optimizeFsrsParameters();
      setFsrsStatus(result.status);
      await refreshOverview();
      const strategyNotice =
        result.strategy === "trained"
          ? "已根据现有复习历史训练出一组个性化参数，并立刻用于后续排程。"
          : result.strategy === "initialized_only"
            ? "当前历史样本还不够多，先根据已有记录估计了初始稳定度参数，并立刻生效。"
            : "当前跨天复习样本还不够，FSRS 暂时继续使用默认参数。";
      setNotice(`FSRS 参数优化已完成。${strategyNotice}`);
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setOptimizingFsrs(false);
    }
  }

  async function handleEvaluateFsrsParameters() {
    setErrorMessage(null);
    setEvaluatingFsrs(true);
    try {
      const evaluation = await evaluateFsrsParameters();
      setFsrsStatus((current) =>
        current
          ? {
              ...current,
              lastEvaluation: evaluation,
            }
          : null,
      );
      await refreshOverview();
      setNotice(
        `FSRS 参数评估已更新。当前 ${evaluation.activeParameterSource === "optimized" ? "优化参数" : "默认参数"} 的 Log loss ${describeFsrsMetric(evaluation.activeLogLoss)}，RMSE(bins) ${describeFsrsMetric(evaluation.activeRmseBins)}。`,
      );
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setEvaluatingFsrs(false);
    }
  }

  async function handleResetFsrsParameters() {
    setErrorMessage(null);
    setResettingFsrs(true);
    try {
      const status = await resetFsrsParameters();
      setFsrsStatus(status);
      await refreshOverview();
      setNotice("FSRS 已恢复为默认参数，后续排程和可回忆率展示都会按默认模型计算。");
    } catch (error) {
      setErrorMessage(asErrorMessage(error));
    } finally {
      setResettingFsrs(false);
    }
  }

  return {
    settingsPageProps: {
      settingsForm,
      fsrsStatus,
      databasePath,
      leetcodeAuthStatus,
      optimizingFsrs,
      evaluatingFsrs,
      resettingFsrs,
      checkingLeetcodeAuth,
      openingLeetcodeAuth,
      clearingLeetcodeAuth,
      onSettingsFormChange: setSettingsForm,
      onOptimizeFsrsParameters: () => void handleOptimizeFsrsParameters(),
      onEvaluateFsrsParameters: () => void handleEvaluateFsrsParameters(),
      onResetFsrsParameters: () => void handleResetFsrsParameters(),
      onExportDatabaseBackup: () => void handleExportDatabaseBackup(),
      onRestoreDatabaseBackup: (backupPath: string) =>
        void handleRestoreDatabaseBackup(backupPath),
      onClearImportCaches: () => void handleClearImportCaches(),
      onRefreshLeetcodeAuthStatus: () => void refreshLeetcodeAuthStatus(true),
      onOpenLeetcodeAuthWindow: () => void handleOpenLeetcodeAuthWindow(),
      onClearLeetcodeAuth: () => void handleClearLeetcodeAuth(),
      onSubmit: handleSettingsSubmit,
    },
  };
}
