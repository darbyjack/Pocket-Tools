import { registerRootComponent } from "expo";
import { createElement } from "react";

import { DatabaseBootstrap } from "./src/ui/DatabaseBootstrap";
import { ThemeProvider } from "./src/ui/ThemeProvider";

function Root() {
  return createElement(ThemeProvider, null, createElement(DatabaseBootstrap));
}

registerRootComponent(Root);
