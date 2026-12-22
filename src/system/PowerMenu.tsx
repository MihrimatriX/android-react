import { useBackHandler, useT } from "../kernel";
import { startActivity } from "../kernel/os";
import { powerOff, restart, usePower } from "../kernel/power";
import { Icon } from "../ui";
import { S } from "./strings";
import { useUi } from "./store";

const close = () => useUi.setState({ powerMenu: false });

/** One UI power menu: opened by holding the side key or from the quick panel. */
export function PowerMenu() {
  const open = useUi(state => state.powerMenu);
  return open ? <Options /> : null;
}

function Options() {
  const t = useT(S);
  useBackHandler(close);
  const emergency = () => {
    close();
    // Emergency calls work from a locked phone, so the dialler opens above the lock screen.
    void startActivity({ app: "phone", action: "DIAL", data: "tel:112", showWhenLocked: usePower.getState().locked });
  };
  const options = [
    { icon: "power_settings_new", label: t("powerOff"), tone: "bg-[#e5342f]", run: powerOff },
    { icon: "restart_alt", label: t("restart"), tone: "bg-[#1f9d57]", run: restart },
    { icon: "sos", label: t("emergency"), tone: "bg-[#c2410c]", run: emergency },
  ];
  return (
    <div role="dialog" aria-modal aria-label={t("power")} className="enter absolute inset-0 z-[96] flex flex-col items-center justify-center gap-10 bg-black/65 text-white backdrop-blur-2xl" onClick={close}>
      {options.map(option => (
        <button
          key={option.icon}
          type="button"
          onClick={event => {
            event.stopPropagation();
            option.run();
          }}
          className="pop flex flex-col items-center gap-3 text-title"
        >
          <span className={`ripple grid size-18 place-items-center rounded-full ${option.tone}`}><Icon name={option.icon} size={34} /></span>
          {option.label}
        </button>
      ))}
    </div>
  );
}

