// Projeto Android dos dois aplicativos (EMIPhoto e EMILayout): um app nativo que abre o site montado num WebView.
// Monte pelo scripts/montar-apk.mjs (npm run apk), que monta o site antes. Veja o README.md desta pasta.
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "emi-android"
include(":app")
