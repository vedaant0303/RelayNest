pub mod commands;
pub mod network;
pub mod state;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::session::register_host_listener,
            commands::session::refresh_device_statuses,
            commands::session::get_local_identity,
            commands::session::rotate_otp,
            commands::session::list_devices,
            commands::session::add_device,
            commands::session::remove_device,
            commands::session::run_remote_terminal_command,
            commands::session::get_settings,
            commands::session::update_settings,
            commands::session::get_recent_sessions,
            commands::session::get_session_snapshot,
            commands::session::create_session,
            commands::session::submit_join_request,
            commands::session::simulate_incoming_join,
            commands::session::decide_join_request,
            commands::session::send_chat_message,
            commands::session::add_annotation,
            commands::session::clear_annotations,
            commands::session::end_session,
            commands::screen::list_monitors,
            commands::screen::select_monitor,
            commands::screen::capture_screen_frame,
            commands::screen::dispatch_remote_input,
            commands::permissions::toggle_screen_sharing,
            commands::permissions::request_remote_control,
            commands::permissions::decide_remote_control,
            commands::permissions::pause_remote_control,
            commands::permissions::stop_sharing,
            commands::transfer::list_transfers,
            commands::transfer::queue_outgoing_file,
            commands::transfer::simulate_incoming_file_offer,
            commands::transfer::approve_incoming_transfer,
            commands::transfer::reject_transfer,
            commands::transfer::cancel_transfer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running RelayNest desktop application");
}
