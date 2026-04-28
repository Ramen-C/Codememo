import { Navigate, Outlet, createHashRouter } from "react-router-dom";

import App from "./App";

function AppScreen() {
  return <App />;
}

function RouteOutlet() {
  return <Outlet />;
}

export const router = createHashRouter([
  {
    path: "/",
    element: <Navigate to="/workspace" replace />,
  },
  {
    path: "/welcome",
    element: <Navigate to="/workspace" replace />,
  },
  {
    path: "/workspace",
    element: <RouteOutlet />,
    children: [
      {
        index: true,
        element: <AppScreen />,
      },
      {
        path: "import",
        element: <AppScreen />,
      },
      {
        path: "studio",
        element: <Navigate to="/workspace/import" replace />,
      },
      {
        path: "studio/quick",
        element: <Navigate to="/workspace/import" replace />,
      },
      {
        path: "studio/custom",
        element: <Navigate to="/workspace/import" replace />,
      },
      {
        path: "browse",
        element: <AppScreen />,
      },
      {
        path: "browse/:cardId",
        element: <AppScreen />,
      },
      {
        path: "review/home",
        element: <AppScreen />,
      },
      {
        path: "review/session",
        element: <AppScreen />,
      },
      {
        path: "review/finished",
        element: <AppScreen />,
      },
      {
        path: "overview",
        element: <AppScreen />,
      },
      {
        path: "settings",
        element: <AppScreen />,
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/workspace" replace />,
  },
]);
