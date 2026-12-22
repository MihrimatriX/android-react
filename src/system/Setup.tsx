import { useState } from "react";
import { formatNumber, hashSecret, useSettings, useT, usePhone, WALLPAPERS, wallpaperCss, type Lang } from "../kernel";
import { finishSetup } from "../kernel/power";
import { setWallpaper } from "../kernel/theme";
import { Button, Icon, PinPad, SamsungMark, TextField } from "../ui";
import { S } from "./strings";

/** Like a Galaxy starting: first the model name on black, then the wordmark glows while the kernel hydrates. */
export function Boot() {
  const t = useT(S);
  return (
    <div className="absolute inset-0 z-[90] grid place-items-center bg-black text-white">
      <p className="col-start-1 row-start-1 text-center opacity-0" style={{ animation: "splash 900ms ease-in-out" }}>
        <span className="block text-headline-lg font-semibold tracking-tight">{t("modelName")}</span>
        <span className="mt-2 block text-body text-white/70">{t("poweredByAndroid")}</span>
      </p>
      <div className="col-start-1 row-start-1 opacity-0" style={{ animation: "wordmark 2.4s 900ms ease-in-out infinite" }}>
        <SamsungMark className="w-60" />
      </div>
      <p className="enter absolute bottom-16 text-body-sm text-white/50" style={{ animationDelay: "500ms" }}>{t("poweredBy")}</p>
    </div>
  );
}

type Step = "welcome" | "name" | "pin" | "confirm" | "wallpaper" | "done";

/** First-boot wizard: language, name, screen lock and wallpaper. */
export function Setup() {
  const t = useT(S);
  const { lang, userName, wallpaper } = useSettings();
  const number = usePhone(state => state.number);
  const [step, setStep] = useState<Step>("welcome");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [languages, setLanguages] = useState(false);

  const savePin = async () => {
    if (confirm !== pin) {
      setMismatch(true);
      setConfirm("");
      return;
    }
    useSettings.setState({ lock: { kind: "pin", hash: await hashSecret(pin) } });
    setStep("wallpaper");
  };
  const submitPin = () => {
    if (step === "confirm") void savePin();
    else if (pin.length >= 4) setStep("confirm");
  };
  const header = (icon: string, title: string, text?: string) => (
    <div className="px-8 pt-12 text-center">
      <Icon name={icon} filled size={34} className="text-primary" />
      <h1 className="mt-4 text-[1.75rem] leading-9 font-bold tracking-tight">{title}</h1>
      {text && <p className="mt-2.5 text-body text-on-surface-variant">{text}</p>}
    </div>
  );
  const footer = (next: () => void, disabled = false, skip?: () => void) => (
    <div className="mt-auto flex flex-col items-stretch gap-1 px-8 pt-4" style={{ paddingBottom: "calc(var(--inset-bottom) + 1rem)" }}>
      <Button onClick={next} disabled={disabled} className="h-12! text-body!">{t("next")}</Button>
      {skip && <Button variant="text" onClick={skip}>{t("skip")}</Button>}
    </div>
  );

  return (
    <div className="enter absolute inset-0 z-[90] flex flex-col overflow-y-auto bg-surface text-on-surface" style={{ paddingTop: "var(--inset-top)" }}>
      {step === "welcome" && (
        <>
          {/* The wash of colour behind a Galaxy's first screen. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70" style={{ background: "radial-gradient(90% 45% at 100% 0%, #7fb2ff66, transparent), radial-gradient(90% 50% at 0% 100%, #9d8bff55, transparent), radial-gradient(70% 40% at 100% 85%, #6fe0d544, transparent)" }} />
          <div className="relative px-9 pt-40">
            <h1 className="text-[3rem] leading-none font-bold tracking-tight">{t("welcome")}</h1>
            <p className="mt-4 text-body-lg text-on-surface-variant">{t("welcomeText")}</p>
            <button type="button" aria-expanded={languages} onClick={() => setLanguages(!languages)} className="ripple mt-9 flex h-12 items-center gap-2.5 rounded-full bg-on-surface/8 px-5 text-body font-semibold">
              <Icon name="language" size={20} />
              {t(lang === "tr" ? "langTr" : "langEn")}
              <Icon name={languages ? "expand_less" : "expand_more"} size={20} />
            </button>
            {languages && (
              <div role="radiogroup" aria-label={t("language")} className="pop mt-2 w-60 overflow-hidden rounded-3xl bg-surface-container shadow-lg">
                {(["tr", "en"] as Lang[]).map(code => (
                  <button key={code} type="button" role="radio" aria-checked={lang === code} onClick={() => {
                    useSettings.setState({ lang: code });
                    setLanguages(false);
                  }} className={`ripple flex h-13 w-full items-center justify-between px-5 text-body ${lang === code ? "font-semibold text-primary" : ""}`}>
                    {t(code === "tr" ? "langTr" : "langEn")}
                    {lang === code && <Icon name="check" size={20} />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative mt-auto flex justify-end px-9" style={{ paddingBottom: "calc(var(--inset-bottom) + 2.5rem)" }}>
            <button type="button" aria-label={t("start")} onClick={() => setStep("name")} className="ripple grid size-18 place-items-center rounded-full bg-primary text-on-primary"><Icon name="arrow_forward" size={32} /></button>
          </div>
        </>
      )}
      {step === "name" && (
        <>
          {header("badge", t("yourName"), t("nameHint"))}
          <TextField className="mx-8 mt-8" label={t("name")} value={userName} autoFocus onChange={value => useSettings.setState({ userName: value })} onEnter={() => setStep("pin")} />
          {footer(() => setStep("pin"), !userName.trim())}
        </>
      )}
      {(step === "pin" || step === "confirm") && (
        <>
          {header("lock", t(step === "pin" ? "setPin" : "confirmPin"), mismatch ? t("pinMismatch") : t("pinHint"))}
          <div className="mt-8 flex justify-center">
            <PinPad
              value={step === "pin" ? pin : confirm}
              onChange={step === "pin" ? setPin : setConfirm}
              onSubmit={submitPin}
              labels={{ delete: t("deleteKey"), enter: t("enter") }}
            />
          </div>
          {footer(submitPin, (step === "pin" ? pin : confirm).length < 4, () => setStep("wallpaper"))}
        </>
      )}
      {step === "wallpaper" && (
        <>
          {header("palette", t("pickWallpaper"), t("wallpaperHint"))}
          <div className="mt-8 grid grid-cols-4 gap-3 px-8">
            {Object.keys(WALLPAPERS).map((id, index) => (
              <button
                key={id}
                type="button"
                aria-label={`${t("pickWallpaper")} ${index + 1}`}
                aria-pressed={wallpaper === id}
                onClick={() => void setWallpaper(id)}
                className={`aspect-[9/14] rounded-2xl ${wallpaper === id ? "ring-4 ring-primary ring-offset-2 ring-offset-surface" : ""}`}
                style={{ background: wallpaperCss(id) }}
              />
            ))}
          </div>
          {footer(() => setStep("done"))}
        </>
      )}
      {step === "done" && (
        <>
          {header("check_circle", t("allSet"), t("allSetText", { number: formatNumber(number) || "…" }))}
          <div className="mt-auto flex flex-col px-8" style={{ paddingBottom: "calc(var(--inset-bottom) + 1.5rem)" }}>
            <Button onClick={finishSetup} className="h-12! text-body!">{t("start")}</Button>
          </div>
        </>
      )}
    </div>
  );
}
