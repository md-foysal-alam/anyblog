
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import GlobalSettingsProvider from "./context/GlobalSettingsProvider.jsx";
import "./index.css";
import "./postThemes.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <GlobalSettingsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </GlobalSettingsProvider>
    </BrowserRouter>
  </React.StrictMode>
);