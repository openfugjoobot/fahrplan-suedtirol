import { createRoot } from "react-dom/client";
import { I18nProvider } from "../../src/i18n/provider";
import { getMessages } from "../../src/i18n/messages";
import { App } from "./App";

const container = document.getElementById("root");
if (!container) throw new Error("#root fehlt in index.html");

/*
  Die Specimens zeigen die App in ihrer Primärsprache Deutsch. Der erklärende
  Text des Sheets bleibt Englisch; die Sprachvergleichsseite zeigt de/it/en.
*/
createRoot(container).render(
  <I18nProvider locale="de" messages={getMessages("de")}>
    <App />
  </I18nProvider>,
);
