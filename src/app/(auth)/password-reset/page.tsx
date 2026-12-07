import type { Metadata } from "next";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "パスワード再設定" };

// SC-03 パスワード再設定（メール入力）
export default function PasswordResetPage() {
  return <ResetRequestForm />;
}
