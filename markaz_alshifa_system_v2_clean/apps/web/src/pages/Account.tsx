// «حسابي»: عرض بيانات المستخدم فقط، لا تعديل فيها (قرار صاحب المشروع، 16 ديسمبر 2026).
// التصميم المعتمد: الشكل 1 «بطاقة الهوية» في docs/03-design/screens/account/options.png، بتنظيم أحسن:
// بطاقة هوية واحدة، ثم «فروعي» و«حلقاتي». شارات لا جمل.
import type { User } from "../lib/api";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";

/** الحرف الأول من الاسم الظاهر: دائرة الحساب في الشريط العلوي وفي البطاقة. */
export const initialOf = (name: string) => [...name.trim()][0] ?? "؟";

export function Account({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { data } = useSync();
  const passwordChangeEnabled = data?.settings.password_change_enabled ?? user.passwordChangeEnabled !== false;
  const branches = user.branchIds === null ? null
    : user.branchIds.map((id) => data?.branches.find((b) => b.id === id)?.name).filter((n): n is string => Boolean(n));
  const circles = user.circleIds?.map((id) => data?.circles.find((c) => c.id === id)?.name).filter((n): n is string => Boolean(n)) ?? [];

  return (
    <>
      <PageHead title="حسابي" />
      <section className="account">
        <div className="id-card">
          <span className="avatar" aria-hidden>{initialOf(user.displayName)}</span>
          <div className="id-text">
            <strong>{user.displayName}</strong>
            <span className="ltr">{user.username}</span>
          </div>
          {/* الاسم الظاهر قد يكون اسم الدور نفسه («مديرة المركز»): لا يُكرر */}
          {user.roleLabel !== user.displayName && <span className="role-badge">{user.roleLabel}</span>}
        </div>
        {passwordChangeEnabled && (
          <a className="acc-row" href={href("change-password")}>
            <span className="acc-row-icon"><NavIcon name="key" /></span>تغيير كلمة المرور<NavIcon name="chev" />
          </a>
        )}

        <div className="acc-block">
          <h3>فروعي {branches && <span className="num">{branches.length}</span>}</h3>
          <ul className="acc-chips">
            {branches === null ? <li>كل الفروع</li> : branches.map((b) => <li key={b}>{b}</li>)}
          </ul>
        </div>

        {circles.length > 0 && (
          <div className="acc-block">
            <h3>حلقاتي <span className="num">{circles.length}</span></h3>
            <ul className="acc-chips">{circles.map((circle) => <li key={circle}>{circle}</li>)}</ul>
          </div>
        )}

        <button type="button" className="acc-row acc-logout" onClick={onLogout}>
          <span className="acc-row-icon"><NavIcon name="logout" /></span>خروج
        </button>
      </section>
    </>
  );
}
