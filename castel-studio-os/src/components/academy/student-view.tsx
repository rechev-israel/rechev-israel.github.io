import { db } from "@/lib/db";
import { getI18n } from "@/i18n";
import { formatDate, formatDateTime, formatILS, fullName } from "@/lib/utils";
import { totalInstructionalHours } from "@/domain/academy";
import { enrollmentSummary } from "@/server/services/academy";
import { studentAction, studentLogoutAction, studentPasswordAction } from "@/server/actions/learning";
import { BrandMark, Wordmark } from "@/components/shell/brand";
import { PreferenceToggles } from "@/components/shell/preferences";
import { PrintButton } from "@/components/print-button";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Input, Label, Textarea } from "@/components/ui";
import { MediaInput } from "@/components/community/media-input";
import { LessonVideo } from "./video";

const box = "rounded-2xl border border-border bg-surface p-5";

/** The student's own area. Opened by the personal link (token) or by phone + password; shows only this student's data. */
export async function StudentView({ studentId, token }: { studentId: string; token: string | null }) {
  const student = await db.student.findUniqueOrThrow({
    where: { id: studentId },
    include: { enrollments: { where: { status: { not: "CANCELLED" } }, include: { cohort: { include: { course: { include: { materials: { orderBy: [{ lessonNumber: "asc" }, { createdAt: "asc" }] } } }, lessons: { orderBy: { number: "asc" } }, instructor: { select: { name: true } } } }, payments: true, attendance: true } } },
  });
  const enrollIds = student.enrollments.map((e) => e.id);
  const [modules, progress, work, testimonial] = await Promise.all([
    db.courseModule.findMany({ where: { published: true, courseId: { in: student.enrollments.map((e) => e.cohort.courseId) } }, orderBy: { number: "asc" } }),
    db.moduleProgress.findMany({ where: { enrollmentId: { in: enrollIds } } }),
    db.homeworkSubmission.findMany({ where: { studentId }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.studentTestimonial.findUnique({ where: { studentId } }),
  ]);
  const media = await db.studentMedia.findMany({ where: { studentId }, select: { id: true, mime: true } });
  const { t, locale } = await getI18n();
  const L = (he: string, en: string) => (locale === "he" ? he : en);
  const now = new Date(), act = studentAction.bind(null, token);
  const src = (id: string) => `/api/student/media/${id}${token ? `?pt=${token}` : ""}`;
  const Media = ({ ids }: { ids: string[] }) => (
    <div className="mt-2 flex flex-wrap gap-2">{ids.map((id) => (media.find((m) => m.id === id)?.mime.startsWith("video/")
      ? <video key={id} src={src(id)} controls playsInline preload="metadata" className="h-40 rounded-lg" />
      // eslint-disable-next-line @next/next/no-img-element
      : <img key={id} src={src(id)} alt={L("עבודה של התלמיד", "Student work")} loading="lazy" className="h-40 rounded-lg object-cover" />))}</div>
  );
  const ST: Record<string, [string, "success" | "warning" | "neutral"]> = { SUBMITTED: [L("ממתין לבדיקה", "Awaiting review"), "neutral"], APPROVED: [L("אושר", "Approved"), "success"], REDO: [L("לתקן ולשלוח שוב", "Please redo"), "warning"] };
  const portfolio = work.filter((w) => w.portfolio);
  return (
    <main className="silver min-h-dvh">
      <header className="no-print safe-top mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-3"><BrandMark /><Wordmark sub="ACADEMY · STUDENT" /></div>
        <div className="flex items-center gap-2">
          <PreferenceToggles locale={locale} t={t} />
          {!token && <form action={studentLogoutAction}><SubmitButton variant="ghost" size="sm">{t.common.logout}</SubmitButton></form>}
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-4 px-4 pb-16">
        <h1 className="font-display text-3xl font-bold">{L("שלום", "Hi")} {student.firstName}</h1>
        {student.enrollments.length === 0 && <p className="text-muted">{L("אין רישום פעיל כרגע.", "No active enrollment yet.")}</p>}
        {token && !student.passwordHash && (
          <details className={box}>
            <summary className="cursor-pointer font-semibold">{L("בחירת סיסמה לכניסה קבועה", "Choose a password for easy sign-in")}</summary>
            <p className="mt-2 text-sm text-muted">{student.phone ? L("אחרי הבחירה נכנסים עם הטלפון והסיסמה, בלי הקישור.", "After this you sign in with your phone and password, without the link.") : L("קודם בקשו מהמדריך להוסיף את הטלפון שלכם לכרטיס.", "First ask your instructor to add your phone number.")}</p>
            {student.phone && <PasswordForm token={token} L={L} />}
          </details>
        )}
        {student.enrollments.map((e) => {
          const c = e.cohort.course, s = enrollmentSummary(e, c.lessonCount), nextLesson = e.cohort.lessons.find((l) => l.startsAt > now);
          const mods = modules.filter((m) => m.courseId === c.id), done = new Set(progress.filter((p) => p.enrollmentId === e.id).map((p) => p.moduleId));
          const mine = work.filter((w) => w.enrollmentId === e.id);
          return (
            <section key={e.id} className="space-y-4">
              <div className={box}>
                <p className="text-[11px] tracking-[0.25em] text-gold">{c.format === "GROUP" ? "GROUP" : "PRIVATE VIP"}</p>
                <h2 className="mt-1 font-display text-2xl font-bold">{locale === "he" ? c.nameHe : c.nameEn}</h2>
                <p className="text-sm text-muted">{e.cohort.name} · {c.lessonCount} {t.landing.lessonsTotal} · {totalInstructionalHours(c.lessonDurations)} {t.landing.hoursTotal}{e.cohort.instructor ? ` · ${e.cohort.instructor.name}` : ""}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{t.academy.progress}</p><p className="text-xl font-semibold">{e.progress}%</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="h-full bg-gold" style={{ width: `${e.progress}%` }} /></div></div>
                  <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{t.academy.attendance}</p><p className="text-xl font-semibold">{s.attended}/{c.lessonCount}</p></div>
                  <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{t.academy.paid}</p><p className="text-xl font-semibold">{formatILS(s.paid, locale)}</p></div>
                  <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">{t.academy.balance}</p><p className={`text-xl font-semibold ${s.balance ? "text-warning" : "text-success"}`}>{formatILS(s.balance, locale)}</p></div>
                </div>
                {nextLesson && <p className="mt-4 rounded-lg border border-gold/30 bg-gold-soft/40 p-3 text-sm">{L("המפגש הבא", "Next lesson")}: <b>{t.academy.lesson} {nextLesson.number}</b> · {formatDateTime(nextLesson.startsAt, locale)}{nextLesson.topic ? ` · ${nextLesson.topic}` : ""}</p>}
              </div>

              {mods.length > 0 && (
                <div className={box}>
                  <h3 className="mb-1 font-semibold">{L("השיעורים", "Lessons")}</h3>
                  <p className="mb-3 text-xs text-muted">{L(`השלמת ${done.size} מתוך ${mods.length}`, `${done.size} of ${mods.length} completed`)}</p>
                  <div className="space-y-2">
                    {mods.map((m) => (
                      <details key={m.id} className="rounded-xl bg-surface-2 p-3">
                        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm"><span><b>{m.number}.</b> {locale === "en" && m.titleEn ? m.titleEn : m.titleHe}</span>{done.has(m.id) && <Badge tone="success">{L("הושלם", "Done")}</Badge>}</summary>
                        <div className="space-y-3 pt-2 text-sm">
                          {m.videoUrl && <LessonVideo url={m.videoUrl} label={L("סרטון השיעור", "Lesson video")} />}
                          {m.body && <p className="whitespace-pre-wrap text-muted">{m.body}</p>}
                          {m.homework && <div className="rounded-lg border border-gold/30 p-3"><p className="mb-1 font-medium">{L("שיעורי בית", "Homework")}</p><p className="whitespace-pre-wrap text-muted">{m.homework}</p></div>}
                          <ActionForm action={act}><input type="hidden" name="op" value={`${done.has(m.id) ? "undone" : "done"}|${e.id}|${m.id}`} /><SubmitButton size="sm" variant="secondary">{done.has(m.id) ? L("סימון כלא הושלם", "Mark as not done") : L("סיימתי את השיעור", "Mark as done")}</SubmitButton></ActionForm>
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              )}

              <div className={box}>
                <h3 className="mb-3 font-semibold">{L("הגשת שיעורי בית", "Submit homework")}</h3>
                <ActionForm action={act} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="op" value={`submit|${e.id}`} />
                  {mods.length > 0 && <div><Label>{L("לאיזה שיעור?", "Which lesson?")}</Label><select name="moduleId" className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm"><option value="">{L("כללי", "General")}</option>{mods.map((m) => <option key={m.id} value={m.id}>{m.number}. {m.titleHe}</option>)}</select></div>}
                  <div><Label>{L("מה עשית? יש שאלה?", "What did you do? Any question?")}</Label><Textarea name="text" maxLength={2000} rows={3} /></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <MediaInput name="media1" imagesOnly label={L("תמונה: לפני", "Photo: before")} />
                    <MediaInput name="media2" imagesOnly label={L("תמונה: אחרי", "Photo: after")} />
                  </div>
                  <div><Label>{L("קישור לסרטון (לא חובה)", "Video link (optional)")}</Label><Input name="linkUrl" type="url" dir="ltr" placeholder="https://" /></div>
                  <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="publicConsent" className="mt-0.5" />{L("מותר ל-il.cutzz להציג את התמונות באתר. יש לי אישור מהמצולם. אפשר לבטל בכל רגע.", "il.cutzz may show these photos on its website. The person in them agreed. I can withdraw this anytime.")}</label>
                  <SubmitButton>{L("שליחה למדריך", "Send to instructor")}</SubmitButton>
                </ActionForm>
                <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted">{L("הגשה של סרטון קצר מהטלפון", "Upload a short video")}</summary>
                  <ActionForm action={act} resetOnSuccess className="mt-3 space-y-3"><input type="hidden" name="op" value={`submit|${e.id}`} /><MediaInput name="media1" required label={L("סרטון עד 2.8MB. סרטון ארוך שולחים כקישור.", "Video up to 2.8MB. Send longer ones as a link.")} /><Textarea name="text" rows={2} maxLength={2000} placeholder={L("הערה", "Note")} /><SubmitButton size="sm">{L("שליחה", "Send")}</SubmitButton></ActionForm>
                </details>
                {mine.length > 0 && (
                  <ul className="mt-5 space-y-3">
                    {mine.map((w) => (
                      <li key={w.id} className="rounded-xl bg-surface-2 p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted">{formatDateTime(w.createdAt, locale)}{w.moduleId ? ` · ${mods.find((m) => m.id === w.moduleId)?.titleHe ?? ""}` : ""}</span><Badge tone={ST[w.status]?.[1]}>{ST[w.status]?.[0]}</Badge></div>
                        {w.text && <p className="mt-2 whitespace-pre-wrap">{w.text}</p>}
                        {w.linkUrl && <a href={w.linkUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-gold underline" dir="ltr">{w.linkUrl}</a>}
                        <Media ids={w.mediaIds} />
                        {w.feedback && <p className="mt-2 whitespace-pre-wrap rounded-lg border border-gold/30 p-3"><b>{L("משוב המדריך", "Instructor feedback")}:</b> {w.feedback}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                          {w.mediaIds.length > 0 && <ActionForm action={act} showSuccess={false}><input type="hidden" name="op" value={`consent|${w.id}|${w.publicConsentAt ? 0 : 1}`} /><SubmitButton size="sm" variant="ghost">{w.publicConsentAt ? L("ביטול אישור הפרסום", "Withdraw publishing consent") : L("אישור פרסום באתר", "Allow publishing")}</SubmitButton></ActionForm>}
                          <ActionForm action={act} showSuccess={false}><input type="hidden" name="op" value={`delete|${w.id}`} /><SubmitButton size="sm" variant="ghost">{t.common.delete}</SubmitButton></ActionForm>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={box}>
                <h3 className="mb-3 font-semibold">{t.academy.schedule}</h3>
                {e.cohort.lessons.length === 0 && <p className="text-sm text-muted">{L("מועדי המפגשים יתעדכנו כאן.", "Lesson dates will appear here.")}</p>}
                <ul className="divide-y divide-border">
                  {e.cohort.lessons.map((l) => {
                    const att = e.attendance.find((a) => a.lessonId === l.id);
                    return (
                      <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <span><b>{t.academy.lesson} {l.number}</b>{l.topic ? ` · ${l.topic}` : ""}<span className="block text-xs text-muted">{formatDateTime(l.startsAt, locale)} · {l.durationMin / 60} {t.common.hours}</span></span>
                        <span className={`text-xs ${att?.status === "PRESENT" ? "text-success" : att?.status === "ABSENT" ? "text-danger" : "text-muted"}`}>{att ? t.attendanceStatus[att.status] : l.startsAt > now ? L("מתוכנן", "Upcoming") : "—"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {c.materials.length > 0 && (
                <div className={box}>
                  <h3 className="mb-3 font-semibold">{t.academy.materials}</h3>
                  <ul className="space-y-2 text-sm">{c.materials.map((m) => (
                    <li key={m.id} className="rounded-lg bg-surface-2 p-3"><p className="font-medium">{m.lessonNumber ? `${t.academy.lesson} ${m.lessonNumber} · ` : ""}{m.title}</p>{m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-xs text-gold underline" dir="ltr">{m.url}</a>}{m.body && <p className="mt-1 whitespace-pre-wrap text-xs text-muted">{m.body}</p>}</li>
                  ))}</ul>
                </div>
              )}
              {e.certificateNumber && (
                <div className="print-plain rounded-2xl border-2 border-gold/60 bg-[#0a0a0b] p-8 text-center text-[#f2ede3] print:bg-white print:text-black">
                  <BrandMark size={52} />
                  <p className="mt-3 text-sm tracking-[0.35em] text-[#c9a44c]">il.cutzz Academy</p>
                  <p className="mt-2 font-display text-3xl font-bold">{L("תעודת סיום", "Certificate of Completion")}</p>
                  <p className="mt-3 font-display text-2xl text-[#e2c478]">{fullName(student)}</p>
                  <p className="mt-2 text-sm">{locale === "he" ? c.nameHe : c.nameEn} · {totalInstructionalHours(c.lessonDurations)} {t.landing.hoursTotal}</p>
                  <p className="mt-3 text-xs text-[#9d978b]" dir="ltr">{e.certificateNumber} · {formatDate(e.certificateIssuedAt, locale)}</p>
                  <div className="no-print mt-4"><PrintButton label={`${t.common.print} / PDF`} /></div>
                </div>
              )}
            </section>
          );
        })}
        {portfolio.length > 0 && <div className={box}><h3 className="font-semibold">{L("תיק העבודות שלי", "My portfolio")}</h3>{portfolio.map((w) => <Media key={w.id} ids={w.mediaIds} />)}</div>}
        {student.enrollments.length > 0 && (
          <div className={box}>
            <h3 className="mb-1 font-semibold">{L("ההמלצה שלי על הקורס", "My testimonial")}</h3>
            {testimonial && <p className="mb-3 text-xs text-muted">{testimonial.published ? L("מפורסמת באתר.", "Published on the website.") : L("ממתינה לאישור בעל העסק.", "Waiting for the owner's approval.")}</p>}
            <ActionForm action={act} className="space-y-3">
              <input type="hidden" name="op" value="testimonial" />
              <div><Label>{L("השם שיופיע", "Name to show")}</Label><Input name="displayName" maxLength={40} defaultValue={testimonial?.displayName ?? student.firstName} /></div>
              <Textarea name="text" rows={3} maxLength={600} defaultValue={testimonial?.text ?? ""} placeholder={L("במילים שלך", "In your own words")} />
              <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" name="consent" className="mt-0.5" />{L("מותר לפרסם את ההמלצה והשם באתר.", "You may publish this testimonial and name on the website.")}</label>
              <SubmitButton size="sm">{L("שליחה", "Send")}</SubmitButton>
            </ActionForm>
            {testimonial && <ActionForm action={act} className="mt-2" showSuccess={false}><input type="hidden" name="op" value="untestimonial" /><SubmitButton size="sm" variant="ghost">{L("מחיקת ההמלצה", "Delete testimonial")}</SubmitButton></ActionForm>}
          </div>
        )}
        {(!token || student.passwordHash) && student.phone && <details className={box}><summary className="cursor-pointer text-sm">{L("החלפת סיסמה", "Change password")}</summary><PasswordForm token={token} L={L} /></details>}
        <p className="pt-6 text-center text-[11px] text-muted">{token ? L("קישור אישי: אל תשתפו אותו.", "Personal link: please don't share it.") + " · " : ""}il.cutzz · {L("אשקלון", "Ashkelon")}</p>
      </div>
    </main>
  );
}

function PasswordForm({ token, L }: { token: string | null; L: (he: string, en: string) => string }) {
  return (
    <ActionForm action={studentPasswordAction.bind(null, token)} className="mt-3 grid gap-3 sm:grid-cols-2">
      <div><Label>{L("סיסמה חדשה (10 תווים, אותיות וספרות)", "New password (10+ letters and digits)")}</Label><Input name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
      <div><Label>{L("שוב, לאימות", "Repeat")}</Label><Input name="password2" type="password" autoComplete="new-password" minLength={10} required /></div>
      <SubmitButton className="sm:col-span-2">{L("שמירת הסיסמה", "Save password")}</SubmitButton>
    </ActionForm>
  );
}
