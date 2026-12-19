// «حسابي»: عرض بيانات المستخدم فقط، لا تعديل فيها (قرار صاحب المشروع، 16 ديسمبر 2026).
// التصميم المعتمد: الشكل 1 «بطاقة الهوية» في docs/design/account/options.png، بتنظيم أحسن:
// بطاقة هوية واحدة، ثم «فروعي»، ثم «أستطيع» مجموعةً بمجال العمل. شارات لا جمل.
import { PERMISSION_GROUPS, PERMISSION_SHORT } from "@alshifa/domain";
import type { User } from "../lib/api";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { PageHead } from "../components/ui";

/** الحرف الأول من الاسم الظاهر: دائرة الحساب في الشريط العلوي وفي البطاقة. */
export const initialOf = (name: string) => [...name.trim()][0] ?? "؟";

export function Account({ user }: { user: User }) {
  const { data } = useSync();
  const passwordChangeEnabled = data?.settings.password_change_enabled ?? user.passwordChangeEnabled !== false;
  const branches = user.branchIds === null ? null
    : user.branchIds.map((id) => data?.branches.find((b) => b.id === id)?.name).filter((n): n is string => Boolean(n));
  const circles = user.circleIds?.map((id) => data?.circles.find((c) => c.id === id)?.name).filter((n): n is string => Boolean(n)) ?? [];
  const groups = PERMISSION_GROUPS.map(([label, ps]) => [label, ps.filter((p) => user.permissions.includes(p))] as const)
    .filter(([, ps]) => ps.length);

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
        {passwordChangeEnabled && <a className="btn btn-quiet btn-sm" href={href("change-password")}>تغيير كلمة المرور</a>}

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

        <div className="acc-block">
          <h3>أستطيع <span className="num">{user.permissions.length}</span></h3>
          {groups.map(([label, ps]) => (
            <div key={label} className="acc-group">
              <span className="acc-group-name">{label}</span>
              <ul className="acc-chips can">{ps.map((p) => <li key={p}>{PERMISSION_SHORT[p]}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
