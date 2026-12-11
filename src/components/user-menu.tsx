import { logout } from "@/app/(auth)/actions";
import { ThemeSync } from "@/components/theme-sync";
import { getCurrentUser } from "@/server/dal";
import { getTheme } from "@/server/services/account-service";

// ヘッダー右上のユーザー表示。ログイン情報を読むため <Suspense> の内側で使う。
export async function UserMenu() {
  const user = await getCurrentUser();
  const theme = await getTheme(user.id);
  return (
    <div className="ml-auto flex items-center gap-4 text-sm whitespace-nowrap md:ml-0">
      <ThemeSync theme={theme} />
      <span className="hidden text-header-muted sm:inline">{user.displayName}</span>
      <form action={logout}>
        <button
          type="submit"
          className="text-header-muted underline decoration-1 underline-offset-4 transition hover:text-header-text"
        >
          ログアウト
        </button>
      </form>
    </div>
  );
}
