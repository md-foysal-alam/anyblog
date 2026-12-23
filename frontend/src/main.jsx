import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import AppErrorBoundary from "./routes/AppErrorBoundary.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { DiscussSocketProvider } from "./context/DiscussSocketContext.jsx";
import GlobalSettingsProvider from "./context/GlobalSettingsProvider.jsx";
import "./index.css";
import "./postThemes.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <GlobalSettingsProvider>
          <AuthProvider>
            <DiscussSocketProvider>
              <App />
            </DiscussSocketProvider>
          </AuthProvider>
        </GlobalSettingsProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  </React.StrictMode>
);
