// Pas de fenêtre console derrière l'app en version finale.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  tauri::Builder::default()
    .run(tauri::generate_context!())
    .expect("Cognito n'a pas pu démarrer");
}
