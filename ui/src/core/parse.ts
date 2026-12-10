import type { Command } from "./types";
import {
  lookupCommandDef,
  type SystemCommandKind,
} from "./commandRegistry";
import {
  procedureCatalog,
  type InvestigationCommandKind,
  type ProcedureCommandKind,
} from "./procedureCatalog";


export const COMMAND_ALIASES: Record<string, ProcedureCommandKind> = {
   // Identity / Authorization
  verify: "verify_identity",
  "verify user": "verify_identity",
  "user verify": "verify_identity",
  "verify identity": "verify_identity",
  "identity verify": "verify_identity",
  "confirm identity": "verify_identity",
  "confirm employee identity": "verify_identity",
  "identity confirm": "verify_identity",
  "confirm user": "verify_identity",
  "user confirm": "verify_identity",
  "confirm account": "verify_identity",
  "account confirm": "verify_identity",
  "confirm id": "verify_identity",
  "id confirm": "verify_identity",
  "verify id": "verify_identity",
  "id verify": "verify_identity",
  "verify account owner": "verify_identity",
  "confirm account owner": "verify_identity",
  "verify requester": "verify_identity",
  "confirm requester": "verify_identity",

  // Password Reset
  "send code": "send_reset_code",
  "code send": "send_reset_code",
  "code send reset": "send_reset_code",
  "send reset code": "send_reset_code",
  "resend_reset_code": "resend_reset_code",
  "resend reset code": "resend_reset_code",
  "resend code": "resend_reset_code",
  "send code again": "resend_reset_code",
  "send reset code again": "resend_reset_code",
  "reset code send": "send_reset_code",
  "send recovery code": "send_reset_code",
  "recovery code send": "send_reset_code",
  "issue reset code": "send_reset_code",
  "reset code issue": "send_reset_code",
  "issue recovery code": "send_reset_code",

  "verify alternate contact": "verify_alternate_contact",
  "confirm alternate contact": "verify_alternate_contact",
  "verify backup contact": "verify_alternate_contact",
  "confirm backup contact": "verify_alternate_contact",
  "verify alternate email": "verify_alternate_contact",
  "confirm alternate email": "verify_alternate_contact",

  "update recovery email": "update_recovery_email",
  "change recovery email": "update_recovery_email",
  "replace recovery email": "update_recovery_email",
  "fix recovery email": "update_recovery_email",
  "update recovery contact": "update_recovery_email",
  "change recovery contact": "update_recovery_email",

  "set password": "set_new_password",
  "password set": "set_new_password",
  "set new password": "set_new_password",
  "new password set": "set_new_password",
  "change password": "set_new_password",
  "password change": "set_new_password",
  "update password": "set_new_password",
  "password update": "set_new_password",

  "test sign in": "test_sign_in",
  "sign in test": "test_sign_in",
  "test signin": "test_sign_in",
  "signin test": "test_sign_in",
  "test login": "test_sign_in",
  "login test": "test_sign_in",
  "check_account_status": "check_account_status",
  "unlock_user_account": "unlock_user_account",
  "test_user_login": "test_user_login",
  "review_account_lockout_events": "review_account_lockout_events",
  "check_windows_credential_manager": "check_windows_credential_manager",
  "remove_outdated_credential": "remove_outdated_credential",
  "test_affected_network_resource": "test_affected_network_resource",
  "verify login": "test_sign_in",
  "login verify": "test_sign_in",
  "confirm login": "test_sign_in",
  "login confirm": "test_sign_in",
  "reset confirm": "confirm_reset",
  "confirm reset": "confirm_reset",
  "confirm password reset": "confirm_reset",
  "password reset confirm": "confirm_reset",
  "complete reset": "confirm_reset",
  "finish reset": "confirm_reset",

    // Email Not Sending — Standard
  "check email status": "check_email_status",
  "email status check": "check_email_status",
  "check email client": "check_email_status",
  "email client check": "check_email_status",
  "check outgoing email": "check_email_status",
  "outgoing email check": "check_email_status",

  "check email connectivity": "check_email_connectivity",
  "test email connectivity": "check_email_connectivity",

  "check webmail": "check_webmail",
  "open webmail": "check_webmail",

  "check work offline": "check_work_offline",
  "check offline setting": "check_work_offline",

  "disable work offline": "disable_work_offline",
  "turn off work offline": "disable_work_offline",

  "test email": "test_email",
  "test send receive": "test_email",

  "check email client profile": "check_email_client_profile",
  "email client profile check": "check_email_client_profile",
  "check email profile": "check_email_client_profile",
  "email profile check": "check_email_client_profile",
  "inspect email client profile": "check_email_client_profile",

  "repair email client profile": "repair_email_client_profile",
  "email client profile repair": "repair_email_client_profile",
  "repair email profile": "repair_email_client_profile",
  "fix email client profile": "repair_email_client_profile",
  "rebuild email client profile": "repair_email_client_profile",

  "enable email client": "enable_email_client",
  "email client enable": "enable_email_client",
  "bring email client online": "enable_email_client",
  "bring email online": "enable_email_client",
  "turn on email client": "enable_email_client",
  "email client online": "enable_email_client",

  "check outbox": "check_outbox",
  "outbox check": "check_outbox",
  "check email outbox": "check_outbox",
  "email outbox check": "check_outbox",
  "inspect outbox": "check_outbox",
  "review outbox": "check_outbox",

  "send stuck outbox email": "send_stuck_outbox_email",
  "stuck outbox email send": "send_stuck_outbox_email",
  "send outbox email": "send_stuck_outbox_email",
  "outbox email send": "send_stuck_outbox_email",
  "resend stuck email": "send_stuck_outbox_email",
  "release stuck email": "send_stuck_outbox_email",

  "send test email": "send_test_email",
  "test email send": "send_test_email",
  "send email test": "send_test_email",
  "test outgoing email": "send_test_email",
  "outgoing email test": "send_test_email",

  "check mailbox storage": "check_mailbox_storage",
  "mailbox storage check": "check_mailbox_storage",
  "mailbox check": "check_mailbox_storage",
  "check email storage": "check_mailbox_storage",
  "check mailbox space": "check_mailbox_storage",

  "check archive policy": "check_archive_policy",
  "archive policy check": "check_archive_policy",
  "check mailbox archive policy": "check_archive_policy",
  "mailbox archive policy check": "check_archive_policy",
  "review archive policy": "check_archive_policy",

  "apply archive policy": "apply_archive_policy",
  "archive policy apply": "apply_archive_policy",
  "apply mailbox archive policy": "apply_archive_policy",
  "mailbox archive policy apply": "apply_archive_policy",
  "enable archive policy": "apply_archive_policy",

  "archive old emails": "archive_old_emails",
  "old emails archive": "archive_old_emails",
  "archive emails": "archive_old_emails",

  "check sync settings": "check_sync_settings",
  "sync settings check": "check_sync_settings",
  "check email sync": "check_sync_settings",
  "email sync check": "check_sync_settings",

  "resync email client": "resync_email_client",
  "email client resync": "resync_email_client",
  "resync email": "resync_email_client",
  "sync email client": "resync_email_client",

  "test email sync": "test_email_sync",
  "email sync test": "test_email_sync",
  "test sync": "test_email_sync",
  "confirm email sync": "test_email_sync",

  "check shared mailbox membership": "check_shared_mailbox_membership",
  "shared mailbox membership check": "check_shared_mailbox_membership",
  "check shared mailbox": "check_shared_mailbox_membership",
  "shared mailbox check": "check_shared_mailbox_membership",
  "check mailbox membership": "check_shared_mailbox_membership",
  "check shared mailbox access membership": "check_shared_mailbox_membership",

  "grant shared mailbox access": "grant_shared_mailbox_access",
  "shared mailbox access grant": "grant_shared_mailbox_access",
  "restore shared mailbox access": "grant_shared_mailbox_access",
  "add shared mailbox access": "grant_shared_mailbox_access",

  "check shared mailbox automapping":
    "check_shared_mailbox_automapping",
  "shared mailbox automapping check":
    "check_shared_mailbox_automapping",
  "check mailbox automapping":
    "check_shared_mailbox_automapping",
  "mailbox automapping check":
    "check_shared_mailbox_automapping",
  "check auto mapping":
    "check_shared_mailbox_automapping",
  "auto mapping check":
    "check_shared_mailbox_automapping",

  "enable shared mailbox automapping":
    "enable_shared_mailbox_automapping",
  "shared mailbox automapping enable":
    "enable_shared_mailbox_automapping",
  "enable mailbox automapping":
    "enable_shared_mailbox_automapping",
  "turn on shared mailbox automapping":
    "enable_shared_mailbox_automapping",
  "turn on auto mapping":
    "enable_shared_mailbox_automapping",
  "restore auto mapping":
    "enable_shared_mailbox_automapping",

  "check outlook mailbox configuration": "check_outlook_mailbox_configuration",
  "outlook mailbox configuration check": "check_outlook_mailbox_configuration",
  "check outlook profile": "check_outlook_mailbox_configuration",
  "outlook profile check": "check_outlook_mailbox_configuration",

  "add shared mailbox to outlook profile": "add_shared_mailbox_to_outlook_profile",
  "shared mailbox add to outlook profile": "add_shared_mailbox_to_outlook_profile",
  "add mailbox to outlook profile": "add_shared_mailbox_to_outlook_profile",
  "add outlook mailbox": "add_shared_mailbox_to_outlook_profile",

  "test shared mailbox access": "test_shared_mailbox_access",
  "shared mailbox access test": "test_shared_mailbox_access",
  "verify shared mailbox access": "test_shared_mailbox_access",
  "confirm shared mailbox access": "test_shared_mailbox_access",

  "check email login status": "check_email_login_status",
  "email login status check": "check_email_login_status",
  "check email login": "check_email_login_status",
  "email login check": "check_email_login_status",

  "check saved email credentials":
    "check_saved_email_credentials",
  "saved email credentials check":
    "check_saved_email_credentials",
  "check stored email credentials":
    "check_saved_email_credentials",
  "stored email credentials check":
    "check_saved_email_credentials",
  "inspect saved email credentials":
    "check_saved_email_credentials",
  "review saved email credentials":
    "check_saved_email_credentials",

  "update saved email credentials":
    "update_saved_email_credentials",
  "saved email credentials update":
    "update_saved_email_credentials",
  "change saved email credentials":
    "update_saved_email_credentials",
  "replace saved email credentials":
    "update_saved_email_credentials",
  "update stored email password":
    "update_saved_email_credentials",
  "replace stored email password":
    "update_saved_email_credentials",

  "reset email session": "reset_email_session",
  "email session reset": "reset_email_session",
  "reset mailbox session": "reset_email_session",
  "clear email session": "reset_email_session",
  "clear mailbox session": "reset_email_session",
  "refresh email session": "reset_email_session",
  "restart email session": "reset_email_session",

  "test email login": "test_email_login",
  "email login test": "test_email_login",
  "confirm email login": "test_email_login",
  "verify email login": "test_email_login",

  // Password Reset Operational Challenge — Recovery Email Never Arrives
  "check filters": "check_inbox_filters",
  "check inbox filters": "check_inbox_filters",
  "inbox filters check": "check_inbox_filters",
  "check email filters": "check_inbox_filters",
  "email filters check": "check_inbox_filters",

  "disable filter": "disable_inbox_filter",
  "disable inbox filter": "disable_inbox_filter",
  "turn off filter": "disable_inbox_filter",
  "remove inbox filter": "disable_inbox_filter",
  "fix inbox filter": "disable_inbox_filter",

    // Account Lockout
  "request account unlock": "request_unlock",
  "request user unlock": "request_unlock",
  "ask for unlock": "request_unlock",
  "request unlock": "request_unlock",
  "unlock request": "request_unlock",
  "unlock requested": "request_unlock",

  "confirm account unlock": "confirm_unlock",
  "verify unlock": "confirm_unlock",
  "confirm account is unlocked": "confirm_unlock",
  "confirm unlock": "confirm_unlock",
  "unlock confirm": "confirm_unlock",
  "unlock confirmed": "confirm_unlock",

  "review failed authentication attempts":
    "review_failed_authentication_attempts",
  "check failed authentication attempts":
    "review_failed_authentication_attempts",
  "review failed sign in attempts":
    "review_failed_authentication_attempts",
  "check failed sign in attempts":
    "review_failed_authentication_attempts",
  "check failed logins":
    "review_failed_authentication_attempts",
  "review failed logins":
    "review_failed_authentication_attempts",
  "find lockout source":
    "review_failed_authentication_attempts",
  "check lockout source":
    "review_failed_authentication_attempts",

  "update saved credentials":
    "update_saved_credentials",
  "change saved credentials":
    "update_saved_credentials",
  "replace saved credentials":
    "update_saved_credentials",
  "update stored password":
    "update_saved_credentials",
  "change stored password":
    "update_saved_credentials",
  "remove saved password":
    "remove_outdated_credential",
  "fix saved credentials":
    "update_saved_credentials",

    // VPN Access
  "check vpn": "check_vpn_access",
  "vpn check": "check_vpn_access",
  "check vpn access": "check_vpn_access",
  "vpn access check": "check_vpn_access",
  "check virtual private network": "check_vpn_access",
  "virtual private network check": "check_vpn_access",

  "enable vpn": "enable_vpn_access",
  "vpn enable": "enable_vpn_access",
  "enable vpn access": "enable_vpn_access",
  "vpn access enable": "enable_vpn_access",
  "grant vpn access": "enable_vpn_access",
  "assign vpn access": "enable_vpn_access",
  "fix vpn": "enable_vpn_access",
  "setup vpn": "enable_vpn_access",
  "configure vpn": "enable_vpn_access",

  // MFA / Multi-Factor Authentication
  "check mfa": "check_mfa_status",
  "mfa check": "check_mfa_status",
  "check multi factor authentication": "check_mfa_status",
  "multi factor authentication check": "check_mfa_status",
  "check multi factor": "check_mfa_status",
  "multi factor check": "check_mfa_status",
  "check 2fa": "check_mfa_status",
  "2fa check": "check_mfa_status",
  "check mfa status": "check_mfa_status",
  "mfa status check": "check_mfa_status",
  "check mfa code": "check_mfa_status",

  "check registered mfa device": "check_registered_mfa_device",
  "registered mfa device check": "check_registered_mfa_device",
  "check registered device": "check_registered_mfa_device",
  "registered device check": "check_registered_mfa_device",
  "check mfa device": "check_registered_mfa_device",
  "mfa device check": "check_registered_mfa_device",
  "review mfa device": "check_registered_mfa_device",
  "check authentication device": "check_registered_mfa_device",

  "remove old mfa device": "remove_old_mfa_device",
  "old mfa device remove": "remove_old_mfa_device",
  "remove old device": "remove_old_mfa_device",
  "old device remove": "remove_old_mfa_device",
  "remove registered mfa device": "remove_old_mfa_device",
  "delete old mfa device": "remove_old_mfa_device",
  "unregister old mfa device": "remove_old_mfa_device",
  "remove previous mfa device": "remove_old_mfa_device",

  "reset mfa status": "reset_mfa_method",
  "mfa status reset": "reset_mfa_method",
  "reset mfa": "reset_mfa_method",
  "mfa reset": "reset_mfa_method",
  "reset mfa method": "reset_mfa_method",
  "mfa method reset": "reset_mfa_method",
  "reset multi factor authentication": "reset_mfa_method",
  "reset multi factor": "reset_mfa_method",
  "reset 2fa": "reset_mfa_method",
  "fix mfa": "reset_mfa_method",
  "mfa fix": "reset_mfa_method",

  "configure mfa": "reset_mfa_method",
  "mfa configure": "reset_mfa_method",
  "setup mfa": "reset_mfa_method",
  "mfa setup": "reset_mfa_method",
  "enable mfa": "reset_mfa_method",
  "mfa enable": "reset_mfa_method",

  "test mfa": "test_mfa_login",
  "mfa test": "test_mfa_login",
  "test mfa login": "test_mfa_login",
  "mfa login test": "test_mfa_login",
  "test mfa code": "test_mfa_login",
  "test multi factor authentication": "test_mfa_login",
  "test multi factor": "test_mfa_login",
  "test 2fa": "test_mfa_login",

  // Disk / Storage
  "check disk space": "check_disk_space",
  "disk space check": "check_disk_space",
  "check space": "check_disk_space",
  "space check": "check_disk_space",

  "clean temp files": "clear_temp_files",
  "clean temporary files": "clear_temp_files",
  "clear temp files": "clear_temp_files",
  "clear temporary files": "clear_temp_files",
  "remove temp files": "clear_temp_files",
  "remove temporary files": "clear_temp_files",
  "delete temp files": "clear_temp_files",
  "delete temporary files": "clear_temp_files",

  "confirm storage": "confirm_storage_available",
  "storage confirm": "confirm_storage_available",
  "check storage available": "confirm_storage_available",
  "check storage availabilty": "confirm_storage_available",
  "check storage availability": "confirm_storage_available",
  "storage check": "confirm_storage_available",
  "storage usage check": "confirm_storage_available",
  "verify storage": "confirm_storage_available",
  "storage verify": "confirm_storage_available",
  "confirm disk space": "confirm_storage_available",

  // WiFi
  "check wifi": "check_wifi_status",
  "wifi check": "check_wifi_status",
  "check wireless status": "check_wifi_status",
  "wireless status check": "check_wifi_status",
  "enable wifi": "enable_wifi",
  "wifi enable": "enable_wifi",
  "turn on wifi": "enable_wifi",
  "turn wifi on": "enable_wifi",
  "enable wireless": "enable_wifi",

  "check wifi profile": "check_wifi_profile",
  "wifi profile check": "check_wifi_profile",
  "check wireless profile": "check_wifi_profile",
  "wireless profile check": "check_wifi_profile",

  "remove corrupted wifi profile": "remove_corrupted_wifi_profile",
  "delete corrupted wifi profile": "remove_corrupted_wifi_profile",
  "forget corrupted wifi profile": "remove_corrupted_wifi_profile",
  "remove wifi profile": "remove_corrupted_wifi_profile",
  "forget wifi network": "remove_corrupted_wifi_profile",

  "reconnect wifi": "reconnect_wifi",
  "wifi reconnect": "reconnect_wifi",
  "reconnect wireless": "reconnect_wifi",
  "connect to wifi again": "reconnect_wifi",

  "test wifi": "test_connection",
  "wifi test": "test_connection",
  "test internet": "test_connection",
  "internet test": "test_connection",
  "confirm internet": "test_connection",

  "test connection": "test_connection",
  "connection test": "test_connection",
  "test_connection": "test_connection",

  "confirm connection": "confirm_connection",
  "test vpn connection": "confirm_connection",
  "vpn connection test": "confirm_connection",
  "confirm vpn connection": "confirm_connection",

    // Internet / Network Adapter
  "check network status": "check_network_status",
  "network status check": "check_network_status",
  "check internet status": "check_network_status",
  "internet status check": "check_network_status",

  "check proxy settings": "check_proxy_settings",
  "proxy settings check": "check_proxy_settings",
  "check proxy": "check_proxy_settings",
  "proxy check": "check_proxy_settings",
  "inspect proxy settings": "check_proxy_settings",

  "disable incorrect proxy": "disable_incorrect_proxy",
  "disable proxy": "disable_incorrect_proxy",
  "turn off proxy": "disable_incorrect_proxy",
  "remove proxy": "disable_incorrect_proxy",
  "clear proxy settings": "disable_incorrect_proxy",

  "check network adapter": "check_network_adapter",
  "network adapter check": "check_network_adapter",
  "check adapter": "check_network_adapter",
  "adapter check": "check_network_adapter",

  "restart network adapter": "restart_network_adapter",
  "network adapter restart": "restart_network_adapter",
  "restart adapter": "restart_network_adapter",
  "adapter restart": "restart_network_adapter",

  "test internet connection": "test_internet_connection",
  "internet connection test": "test_internet_connection",
  "test internet access": "test_internet_connection",
  "confirm internet access": "test_internet_connection",

  // DNS
  "check dns configuration": "check_dns_configuration",
  "dns configuration check": "check_dns_configuration",
  "check dns settings": "check_dns_configuration",
  "dns settings check": "check_dns_configuration",

  "test dns server connectivity": "test_dns_server_connectivity",
  "dns server connectivity test": "test_dns_server_connectivity",
  "test dns server": "test_dns_server_connectivity",
  "check dns server connectivity": "test_dns_server_connectivity",

  "test dns resolution": "test_dns_resolution",
  "dns resolution test": "test_dns_resolution",
  "test hostname resolution": "test_dns_resolution",
  "check dns resolution": "test_dns_resolution",
  "ipconfig /all": "ipconfig_all",
  "ipconfig /renew": "ipconfig_renew",
  "ping 192.168.1.1": "ping_default_gateway",
  "ping 8.8.8.8": "ping_external_ip",
  "nslookup": "nslookup",
  "nslookup google.com": "nslookup",
  "nslookup portal.office.example": "nslookup",
  "ipconfig /displaydns": "ipconfig_displaydns",
  "ipconfig /flushdns": "ipconfig_flushdns",
  "ping portal.office.example": "ping_portal_hostname",
  "test_website_access": "test_website_access",

  "correct dns configuration": "correct_dns_configuration",
  "fix dns configuration": "correct_dns_configuration",
  "update dns configuration": "correct_dns_configuration",
  "set dns configuration": "correct_dns_configuration",

  // Network Speed
  "check speed": "check_network_speed",
  "speed check": "check_network_speed",
  "check network speed": "check_network_speed",
  "network speed check": "check_network_speed",
  "test internet speed": "check_network_speed",
  "internet speed test": "check_network_speed",
  "run speed test": "check_network_speed",
  "speed test": "check_network_speed",

  // Ethernet
  "check ethernet": "check_ethernet_connection",
  "ethernet check": "check_ethernet_connection",
  "check ethernet cable": "check_ethernet_connection",
  "ethernet cable check": "check_ethernet_connection",
  "inspect ethernet": "check_ethernet_connection",
  "inspect cable": "check_ethernet_connection",

  "reconnect ethernet": "reconnect_ethernet_cable",
  "ethernet reconnect": "reconnect_ethernet_cable",
  "reconnect cable": "reconnect_ethernet_cable",
  "cable reconnect": "reconnect_ethernet_cable",
  "plug ethernet back in": "reconnect_ethernet_cable",
  "plug cable back in": "reconnect_ethernet_cable",

  // Network Drive
  "check network drive": "check_network_drive_mapping",
  "network drive check": "check_network_drive_mapping",
  "check drive mapping": "check_network_drive_mapping",
  "drive mapping check": "check_network_drive_mapping",

  "remap drive": "remap_network_drive",
  "drive remap": "remap_network_drive",
  "map network drive": "remap_network_drive",
  "network drive map": "remap_network_drive",
  "remap network drive": "remap_network_drive",
  "map drive": "remap_network_drive",
  "drive map": "remap_network_drive",
  "restore network drive": "remap_network_drive",
  "reconnect network drive": "remap_network_drive",
  "fix network drive": "remap_network_drive",
  "restore network drive access": "remap_network_drive",

  "test network drive": "test_network_drive_access",
  "network drive test": "test_network_drive_access",
  "verify network drive": "test_network_drive_access",
  "confirm network drive": "test_network_drive_access",

  // Shared Drive Access
  "review shared drive access": "check_shared_drive_permissions",
  "review shared drive permissions": "check_shared_drive_permissions",
  "check shared drive": "check_shared_drive_permissions",
  "shared drive check": "check_shared_drive_permissions",
  "check shared drive permissions": "check_shared_drive_permissions",
  "shared drive permissions check": "check_shared_drive_permissions",
  "check drive permissions": "check_shared_drive_permissions",
  "drive permissions check": "check_shared_drive_permissions",

  "grant shared drive access": "grant_shared_drive_access",
  "shared drive access grant": "grant_shared_drive_access",
  "restore shared drive access": "grant_shared_drive_access",
  "add shared drive access": "grant_shared_drive_access",

  "check shared drive access": "test_shared_drive_access",
  "shared drive access check": "test_shared_drive_access",
  "test shared drive": "test_shared_drive_access",
  "shared drive test": "test_shared_drive_access",
  "test shared drive access": "test_shared_drive_access",
  "shared drive access test": "test_shared_drive_access",
  "verify shared drive access": "test_shared_drive_access",
  "confirm shared drive access": "test_shared_drive_access",

  // User Permissions
  "check permissions": "check_user_permissions",
  "permissions check": "check_user_permissions",
  "check user permissions": "check_user_permissions",
  "user permissions check": "check_user_permissions",
  "verify permissions": "check_user_permissions",
  "review permissions": "check_user_permissions",

  "grant drive access": "add_user_to_group",
  "add drive access": "add_user_to_group",
  "restore drive access": "add_user_to_group",
  "add user to group": "add_user_to_group",
  "user add to group": "add_user_to_group",
  "add group membership": "add_user_to_group",
  "group membership add": "add_user_to_group",
  "restore group membership": "add_user_to_group",
  "group membership restore": "add_user_to_group",
  "add to access group": "add_user_to_group",
  "access group add": "add_user_to_group",

  "grant permission": "grant_required_permission",
  "permission grant": "grant_required_permission",
  "grant required permission": "grant_required_permission",
  "restore permission": "grant_required_permission",
  "grant access": "grant_required_permission",
  "restore access": "grant_required_permission",

  "test permission": "test_permission_access",
  "permission test": "test_permission_access",
  "test permission access": "test_permission_access",
  "permission access test": "test_permission_access",
  "verify permission access": "test_permission_access",
  "confirm permission access": "test_permission_access",

  // Folder Access
  "check folder permissions": "check_folder_permissions",
  "folder permissions check": "check_folder_permissions",
  "check folder access": "check_folder_permissions",
  "folder access check": "check_folder_permissions",
  "review folder access": "check_folder_permissions",

    "check folder security group":
    "check_folder_security_group",
  "folder security group check":
    "check_folder_security_group",
  "check security group":
    "check_folder_security_group",
  "security group check":
    "check_folder_security_group",
  "check group membership":
    "check_folder_security_group",
  "group membership check":
    "check_folder_security_group",

  "grant folder access": "grant_folder_access",
  "folder access grant": "grant_folder_access",
  "restore folder access": "grant_folder_access",
  "grant folder permission": "grant_folder_access",

  "test folder access": "test_folder_access",
  "folder access test": "test_folder_access",
  "verify folder access": "test_folder_access",
  "confirm folder access": "test_folder_access",

  // File Association
  "check file open error": "check_file_open_error",
  "file open error check": "check_file_open_error",
  "check open error": "check_file_open_error",
  "open error check": "check_file_open_error",

  "check associated file": "check_file_association",
  "association file check": "check_file_association",
  "check file association": "check_file_association",
  "file association check": "check_file_association",
  "check default app": "check_file_association",

  "repair file": "repair_file_association",
  "file repair": "repair_file_association",
  "repair file association": "repair_file_association",
  "fix file association": "repair_file_association",
  "repair default app": "repair_file_association",
  "fix default app": "repair_file_association",

  "test file": "test_file_open",
  "file test": "test_file_open",
  "open file": "test_file_open",
  "file open": "test_file_open",
  "test file open": "test_file_open",
  "verify file opens": "test_file_open",
  "confirm file opens": "test_file_open",

  // Printer
  "check printer": "check_printer_status",
  "printer check": "check_printer_status",
  "check printer status": "check_printer_status",
  "check the printer": "check_printer_status",

  "check default printer": "check_default_printer",
  "default printer check": "check_default_printer",
  "check printer default": "check_default_printer",
  "printer default check": "check_default_printer",

  "set default printer": "set_default_printer",
  "default printer set": "set_default_printer",
  "change default printer": "set_default_printer",
  "switch default printer": "set_default_printer",
  "select default printer": "set_default_printer",

  "restart printer": "restart_printer",
  "printer restart": "restart_printer",
  "restart the printer": "restart_printer",
  "reboot printer": "restart_printer",
  "test printer": "print_test_page",
  "printer test": "print_test_page",
  "print test": "print_test_page",
  "print test page": "print_test_page",
  "run print test": "print_test_page",
  "test_printing": "test_printing",
  "check_print_queue": "check_print_queue",
  "check_printer_port": "check_printer_port",
  "check_printer_physical_status": "check_printer_physical_status",
  "confirm_user_resolution": "confirm_user_resolution",
  "check_application_error": "check_application_error",
  "open_powershell": "open_powershell",
  "test-netconnection 192.168.1.50 -port 443": "test_tcp_port_443",
  "test-netconnection 192.168.1.50 -port 8443": "test_tcp_port_8443",
  "ping 192.168.1.50": "ping_application_server",
  "test_application_connection": "test_application_connection",
  "open_kb_app_connectivity": "open_kb_app_connectivity",
  "open_company_reporting_tool": "open_company_reporting_tool",
  "open_reporting_config.ini": "open_reporting_config_ini",
  "netstat -ano | findstr :8080": "inspect_tcp_8080_listener",
  'tasklist /fi "pid eq 4820"': "identify_report_preview_process",
  'tasklist /fi "pid eq 6132"': "identify_company_reporting_process",
  "check_report_preview_tool": "check_report_preview_tool",
  "close_report_preview_tool": "close_report_preview_tool",
  "test_company_reporting_tool": "test_company_reporting_tool",

  // Performance / Memory
  "check memory": "check_memory_usage",
  "memory check": "check_memory_usage",
  "check memory usage": "check_memory_usage",
  "memory usage check": "check_memory_usage",

  "close heavy apps": "close_memory_heavy_apps",
  "heavy apps close": "close_memory_heavy_apps",
  "close memory apps": "close_memory_heavy_apps",
  "close large apps": "close_memory_heavy_apps",
  "close resource heavy apps": "close_memory_heavy_apps",

  "check workstation performance": "test_performance",
  "check computer speed": "test_performance",
  "check computer performance": "test_performance",
  "retest computer speed": "test_performance",
  "test workstation performance": "test_performance",
  "verify issue resolved": "test_performance",
  "confirm workstation performance": "test_performance",

  "open this pc": "check_disk_space",
  "check storage capacity": "check_disk_space",
  "check available storage": "check_disk_space",

  "inspect task manager": "inspect_task_manager",
  "open task manager": "inspect_task_manager",
  "check resource utilization": "inspect_task_manager",
  "check system resources": "inspect_task_manager",
  "review task manager": "inspect_task_manager",
  "ctrl + shift + esc": "inspect_task_manager",

  "inspect resource monitor": "inspect_resource_monitor",
  "open resource monitor": "inspect_resource_monitor",
  "check memory and disk activity": "inspect_resource_monitor",
  "review resource monitor": "inspect_resource_monitor",
  "resmon.exe": "inspect_resource_monitor",
  "resmon": "inspect_resource_monitor",

  "review application support information": "review_application_support_information",
  "check for known application issues": "review_application_support_information",
  "review company sync tool support information": "review_application_support_information",
  "open kb-206": "review_application_support_information",
  "review kb-206": "review_application_support_information",
  "check company sync tool known issues": "review_application_support_information",

  "safely close application": "safely_close_application",
  "close application": "safely_close_application",
  "close company sync tool": "safely_close_application",
  "exit company sync tool": "safely_close_application",

  "reboot computer": "restart_workstation",

  "update application": "install_software_update",
  "update company sync tool": "install_software_update",
  "install approved application update": "install_software_update",
  "install company sync tool 2.4.2": "install_software_update",

  "verify updated application": "check_software_version",
  "verify company sync tool version": "check_software_version",
  "check updated application version": "check_software_version",
  "check application version": "check_software_version",

  "verify system resource utilization": "verify_system_resource_utilization",
  "recheck system resources": "verify_system_resource_utilization",
  "verify resource utilization": "verify_system_resource_utilization",
  "retest system resources": "verify_system_resource_utilization",
  "verify memory and disk activity": "verify_system_resource_utilization",

  "test performance": "test_performance",
  "performance test": "test_performance",
  "test system performance": "test_performance",
  "confirm performance": "test_performance",

  // Running Apps
  "see running apps": "check_running_apps",
  "check open apps": "check_running_apps",
  "check open applications": "check_running_apps",
  "check running apps": "check_running_apps",
  "running apps check": "check_running_apps",
  "close unnecessary apps": "close_unnecessary_apps",
  "close extra apps": "close_unnecessary_apps",
  "close unused apps": "close_unnecessary_apps",
  "close unneeded apps": "close_unnecessary_apps",
  "close extra programs": "close_unnecessary_apps",

  // Application
  "check application": "check_app_status",
  "application check": "check_app_status",
  "check app": "check_app_status",
  "app check": "check_app_status",
  "check application status": "check_app_status",
  "check app status": "check_app_status",

  "restart app": "restart_application",
  "app restart": "restart_application",
  "restart application": "restart_application",
  "restart app process": "restart_application",
  "app process restart": "restart_application",
  "application restart": "restart_application",
  "reopen app": "restart_application",
  "reopen application": "restart_application",

  "test application": "test_application_launch",
  "application test": "test_application_launch",
  "test app": "test_application_launch",
  "app test": "test_application_launch",
  "launch application": "test_application_launch",
  "launch app": "test_application_launch",
  "verify app opens": "test_application_launch",
  "confirm app opens": "test_application_launch",

  "check license": "check_license_assignment",
  "license check": "check_license_assignment",
  "check license assignment": "check_license_assignment",
  "license assignment check": "check_license_assignment",
  "check software license": "check_license_assignment",
  "software license check": "check_license_assignment",
  "check app license": "check_license_assignment",
  "app license check": "check_license_assignment",

  "grant license": "assign_software_license",
  "give license": "assign_software_license",
  "add license": "assign_software_license",
  "assign license": "assign_software_license",
  "license assign": "assign_software_license",
  "assign software license": "assign_software_license",
  "software license assign": "assign_software_license",
  "assign app license": "assign_software_license",
  "app license assign": "assign_software_license",
  "add software license": "assign_software_license",
  "add app license": "assign_software_license",

  "check software version": "check_software_version",
  "software version check": "check_software_version",
  "check version": "check_software_version",
  "version check": "check_software_version",
  "check update": "check_software_version",
  "update check": "check_software_version",

  "install update": "install_software_update",
  "update install": "install_software_update",
  "install software update": "install_software_update",
  "update software": "install_software_update",
  "apply update": "install_software_update",
  "install patch": "install_software_update",

  // Mouse / Keyboard
  "check device": "check_device_connection",
  "device check": "check_device_connection",
  "check device connection": "check_device_connection",
  "device connection check": "check_device_connection",
  "check mouse": "check_device_connection",
  "mouse check": "check_device_connection",
  "check keyboard": "check_device_connection",
  "keyboard check": "check_device_connection",

  "reconnect device": "reconnect_device",
  "device reconnect": "reconnect_device",
  "reconnect mouse": "reconnect_device",
  "reconnect keyboard": "reconnect_device",

  "test device": "test_input_device",
  "device test": "test_input_device",
  "test input": "test_input_device",
  "input test": "test_input_device",
  "test mouse keyboard": "test_input_device",
  "test mouse": "test_input_device",
  "test keyboard": "test_input_device",

  // Browser
  "check browser cache": "check_browser_cache",
  "check cache": "check_browser_cache",
  "review browser cache": "check_browser_cache",
  "inspect browser cache": "check_browser_cache",

  "clear browser cache": "clear_browser_cache",
  "clear cache": "clear_browser_cache",
  "delete browser cache": "clear_browser_cache",
  "remove cached browser data": "clear_browser_cache",

  "check extensions": "check_browser_extensions",
  "extensions check": "check_browser_extensions",
  "check browser extensions": "check_browser_extensions",
  "browser extensions check": "check_browser_extensions",

  "disable extensions": "disable_unnecessary_extensions",
  "extensions disable": "disable_unnecessary_extensions",
  "disable unnecessary extensions": "disable_unnecessary_extensions",
  "turn off extensions": "disable_unnecessary_extensions",
  "remove extensions": "disable_unnecessary_extensions",

  "test browser": "test_browser_performance",
  "browser test": "test_browser_performance",
  "test browser performance": "test_browser_performance",
  "verify browser": "test_browser_performance",
  "confirm browser performance": "test_browser_performance",

  // Software Install Permissions
  "check install permissions": "check_install_permissions",
  "install permissions check": "check_install_permissions",
  "check software install permissions": "check_install_permissions",
  "software install permissions check": "check_install_permissions",
  "check software installation permissions": "check_install_permissions",
  "software installation permissions check": "check_install_permissions",

  "check software request status": "check_software_request_status",
  "software request status check": "check_software_request_status",
  "check software request": "check_software_request_status",
  "software request check": "check_software_request_status",
  "review software request": "check_software_request_status",

  "approve software request": "approve_software_request",
  "software request approve": "approve_software_request",
  "approve request": "approve_software_request",
  "request approve": "approve_software_request",

  "grant install permissions": "grant_install_permissions",
  "install permissions grant": "grant_install_permissions",
  "grant software install permissions": "grant_install_permissions",
  "software install permissions grant": "grant_install_permissions",
  "grant software installation permissions": "grant_install_permissions",
  "software installation permissions grant": "grant_install_permissions",

  "test software install": "test_software_install",
  "test software installation": "test_software_install",
  "software install test": "test_software_install",
  "software installation test": "test_software_install",
  "test install": "test_software_install",
  "test installation": "test_software_install",
  "install test": "test_software_install",
  "installation test": "test_software_install",

  // Attachment Too Large
  "check attachment": "check_attachment_size",
  "attachment check": "check_attachment_size",
  "check attachment size": "check_attachment_size",
  "attachment size check": "check_attachment_size",
  "check file size": "check_attachment_size",

  "compress file": "compress_attachment",
  "file compress": "compress_attachment",
  "compress attachment": "compress_attachment",
  "attachment compress": "compress_attachment",
  "reduce file size": "compress_attachment",
  "reduce attachment size": "compress_attachment",

  // Monitor / Display
  "check display connection": "check_display_connection",
  "display connection check": "check_display_connection",
  "check monitor connection": "check_display_connection",
  "monitor connection check": "check_display_connection",

  "check display": "check_display_settings",
  "display check": "check_display_settings",
  "check display settings": "check_display_settings",
  "display settings check": "check_display_settings",
  "check monitor": "check_display_settings",
  "monitor check": "check_display_settings",

  "detect monitor": "detect_second_monitor",
  "monitor detect": "detect_second_monitor",
  "detect second monitor": "detect_second_monitor",
  "detect display": "detect_second_monitor",
  "display detect": "detect_second_monitor",
  "find second monitor": "detect_second_monitor",

  "check display enabled status":
    "check_display_enabled_status",
  "display enabled status check":
    "check_display_enabled_status",
  "check second display status":
    "check_display_enabled_status",
  "second display status check":
    "check_display_enabled_status",
  "check if second display is enabled":
    "check_display_enabled_status",
  "check monitor enabled status":
    "check_display_enabled_status",

  "enable second display":
    "enable_second_display",
  "second display enable":
    "enable_second_display",
  "turn on second display":
    "enable_second_display",
  "activate second display":
    "enable_second_display",
  "enable second monitor":
    "enable_second_display",
  "turn on second monitor":
    "enable_second_display",

"test monitor": "test_dual_display",
"monitor test": "test_dual_display",
"test dual display": "test_dual_display",
"dual display test": "test_dual_display",
"verify second monitor": "test_dual_display",
"confirm second monitor": "test_dual_display",

// Second Monitor — Display Adapter Code 43

"check display configuration": "check_display_configuration",
"display configuration check": "check_display_configuration",
"inspect display configuration": "check_display_configuration",

"detect displays": "detect_displays",
"detect connected displays": "detect_displays",
"run display detection": "detect_displays",

"isolate display hardware": "isolate_display_hardware",
"isolate monitor hardware": "isolate_display_hardware",
"test monitor hardware": "isolate_display_hardware",

"reset graphics driver": "reset_graphics_driver",
"graphics driver reset": "reset_graphics_driver",
"reset display driver": "reset_graphics_driver",

"restart workstation": "restart_workstation",
"reboot workstation": "restart_workstation",
"restart computer": "restart_workstation",

"inspect display adapter": "inspect_display_adapter",
"check display adapter": "inspect_display_adapter",
"inspect graphics adapter": "inspect_display_adapter",

"inspect device status": "inspect_device_status",
"check device status": "inspect_device_status",
"review device status": "inspect_device_status",

"update display driver": "update_display_driver",
"update graphics driver": "update_display_driver",
"install display driver update": "update_display_driver",

"reinstall display driver": "reinstall_display_driver",
"reinstall graphics driver": "reinstall_display_driver",
"remove and reinstall display driver": "reinstall_display_driver",

"escalate display issue": "escalate_display_issue",
"escalate monitor issue": "escalate_display_issue",
"escalate display problem": "escalate_display_issue",

// Audio

  "check audio": "check_audio_output",
  "audio check": "check_audio_output",
  "check audio output": "check_audio_output",
  "audio output check": "check_audio_output",
  "check sound": "check_audio_output",
  "sound check": "check_audio_output",

  "check volume": "check_volume_status",
  "volume check": "check_volume_status",
  "check volume status": "check_volume_status",
  "volume status check": "check_volume_status",
  "check sound level": "check_volume_status",

  "select audio output": "select_audio_output",
  "audio output select": "select_audio_output",
  "select sound output": "select_audio_output",
  "sound output select": "select_audio_output",
  "change audio output": "select_audio_output",
  "switch audio output": "select_audio_output",

  "test audio": "test_audio",
  "audio test": "test_audio",
  "test sound": "test_audio",
  "sound test": "test_audio",
  "verify audio": "test_audio",
  "confirm audio": "test_audio",

  // Microphone / Webcam
  "check microphone": "check_microphone_settings",
  "microphone check": "check_microphone_settings",
  "check mic": "check_microphone_settings",
  "mic check": "check_microphone_settings",
  "check microphone settings": "check_microphone_settings",
  "check mic settings": "check_microphone_settings",

  "enable microphone": "enable_microphone",
  "microphone enable": "enable_microphone",
  "enable mic": "enable_microphone",
  "mic enable": "enable_microphone",
  "turn on microphone": "enable_microphone",
  "turn on mic": "enable_microphone",

  "test mic": "test_microphone",
  "mic test": "test_microphone",
  "test microphone": "test_microphone",
  "microphone test": "test_microphone",
  "verify mic": "test_microphone",
  "verify microphone": "test_microphone",
  "confirm mic": "test_microphone",
  "confirm microphone": "test_microphone",

  "check recording device": "check_recording_device",
  "recording device check": "check_recording_device",
  "check input device": "check_recording_device",
  "input device check": "check_recording_device",
  "check microphone input": "check_recording_device",
  "microphone input check": "check_recording_device",
  "check selected microphone": "check_recording_device",
  "review recording device": "check_recording_device",

  "select recording device": "select_recording_device",
  "recording device select": "select_recording_device",
  "select microphone input": "select_recording_device",
  "microphone input select": "select_recording_device",
  "choose recording device": "select_recording_device",
  "switch recording device": "select_recording_device",
  "select correct microphone": "select_recording_device",
  "change microphone input": "select_recording_device",

  // Webcam
  "check webcam settings": "check_webcam_settings",
  "check camera settings": "check_webcam_settings",
  "check the webcam": "check_webcam_settings",
  "check webcam": "check_webcam_settings",
  "webcam check": "check_webcam_settings",

  "enable camera": "enable_webcam",
  "turn on camera": "enable_webcam",
  "enable webcam": "enable_webcam",
  "webcam enable": "enable_webcam",
  "turn on webcam": "enable_webcam",

  "test camera": "test_webcam",
  "check webcam works": "test_webcam",
  "test webcam": "test_webcam",
  "webcam test": "test_webcam",
  "verify webcam": "test_webcam",
  "confirm webcam": "test_webcam",
};

const WIN_RUN_PREFIXES = [
  "win+r",
  "win + r",
  "win+ r",
  "win +r",
  "windows+r",
  "windows + r",
  "windows+ r",
  "windows +r",
] as const;

const WIN_RUN_COMMANDS: ReadonlyArray<
  readonly [string, ProcedureCommandKind]
> = [
  ["cmd", "open_command_prompt"],
  ["cmd.exe", "open_command_prompt"],
  ["powershell", "open_powershell"],
  ["powershell.exe", "open_powershell"],
  ["dsa.msc", "open_active_directory"],
  ["taskmgr", "inspect_task_manager"],
  ["taskmgr.exe", "inspect_task_manager"],
  ["resmon", "inspect_resource_monitor"],
  ["resmon.exe", "inspect_resource_monitor"],
  ["ms-settings:network-status", "check_network_status"],
  ["explorer.exe shell:mycomputerfolder", "check_disk_space"],
];

for (const prefix of WIN_RUN_PREFIXES) {
  for (const [command, kind] of WIN_RUN_COMMANDS) {
    COMMAND_ALIASES[`${prefix} ${command}`] = kind;
  }
}

for (const controlKey of ["ctrl", "control"] as const) {
  for (const escapeKey of ["esc", "escape"] as const) {
    for (const firstPlusBefore of ["", " "] as const) {
      for (const firstPlusAfter of ["", " "] as const) {
        for (const secondPlusBefore of ["", " "] as const) {
          for (const secondPlusAfter of ["", " "] as const) {
            const alias =
              `${controlKey}${firstPlusBefore}+${firstPlusAfter}` +
              `shift${secondPlusBefore}+${secondPlusAfter}${escapeKey}`;

            COMMAND_ALIASES[alias] = "inspect_task_manager";
          }
        }
      }
    }
  }
}

const APPROVED_COMMAND_ALIASES: ReadonlyArray<
  readonly [string, ProcedureCommandKind]
> = [
  ["cmd", "open_command_prompt"],
  ["cmd.exe", "open_command_prompt"],
  ["open command prompt", "open_command_prompt"],
  ["powershell", "open_powershell"],
  ["powershell.exe", "open_powershell"],
  ["open powershell", "open_powershell"],
  ["dsa.msc", "open_active_directory"],
  ["open active directory", "open_active_directory"],
  ["taskmgr", "inspect_task_manager"],
  ["taskmgr.exe", "inspect_task_manager"],
  ["ms-settings:network-status", "check_network_status"],
  ["get-psdrive -psprovider filesystem", "check_disk_space"],
  ["explorer.exe shell:mycomputerfolder", "check_disk_space"],
  ["shutdown /r /t 0", "restart_workstation"],
  ["ping 192.168.1.60", "ping_printer"],
  ["ping printer", "ping_printer"],
  ["open kb-204", "open_kb_204"],
  ["open kb 204", "open_kb_204"],
  ["open kb-205", "open_kb_app_connectivity"],
  ["open kb 205", "open_kb_app_connectivity"],
];

for (const [alias, kind] of APPROVED_COMMAND_ALIASES) {
  COMMAND_ALIASES[alias] = kind;
}

const STRUCTURED_TECHNICAL_INPUT_PREFIX =
  /^(?:ipconfig|ping|nslookup|cmd(?:\.exe)?|powershell(?:\.exe)?|taskmgr(?:\.exe)?|dsa\.msc|resmon(?:\.exe)?|ms-settings:network-status|get-psdrive|explorer\.exe|shutdown|test-netconnection|netstat|tasklist)(?:$|[\s/|,-])/;
const WINDOWS_RUN_INPUT_PREFIX = /^(?:win|windows)\s*\+\s*r(?:$|\s)/;
const TASK_MANAGER_SHORTCUT_INPUT =
  /^(?:ctrl|control)\s*\+\s*shift\s*\+\s*(?:esc|escape)$/;

function containsStructuredTechnicalFragment(input: string): boolean {
  return (
    STRUCTURED_TECHNICAL_INPUT_PREFIX.test(input) ||
    WINDOWS_RUN_INPUT_PREFIX.test(input) ||
    TASK_MANAGER_SHORTCUT_INPUT.test(input)
  );
}

type ProcedureCommand = Extract<
  Command,
  { kind: ProcedureCommandKind }
>;

// Trip wire: catalog procedures must remain simple, non-argument commands.
// If a future procedure requires additional fields, it must receive explicit
// parser construction rather than silently using the generic constructor.
type InvalidSimpleProcedureCommand = {
  [Kind in ProcedureCommandKind]:
    Extract<Command, { kind: Kind }> extends {
      kind: Kind;
      readOnly: false;
    }
      ? Exclude<
          keyof Extract<Command, { kind: Kind }>,
          "kind" | "readOnly"
        > extends never
        ? never
        : Kind
      : Kind;
}[ProcedureCommandKind];

export const SIMPLE_PROCEDURE_COMMAND_COVERAGE:
  InvalidSimpleProcedureCommand extends never
    ? true
    : never = true;

    const INVESTIGATION_COMMAND_KINDS: ReadonlySet<InvestigationCommandKind> =
  new Set([
    "check_primary_display",
    "check_monitor_input_source",
    "test_alternate_display_port",
    "check_for_windows_updates",
  ]);

function isInvestigationCommandKind(
  kind: string,
): kind is InvestigationCommandKind {
  return INVESTIGATION_COMMAND_KINDS.has(
    kind as InvestigationCommandKind
  );
}

function isProcedureCommandKind(
  kind: string,
): kind is ProcedureCommandKind {
  return Object.prototype.hasOwnProperty.call(procedureCatalog, kind);
}

function isSystemCommandKind(
  kind: string,
): kind is SystemCommandKind {
  return (
    kind === "start" ||
    kind === "restart" ||
    kind === "quit" ||
    kind === "debug" ||
    kind === "view_scorecard" ||
    kind === "select" ||
    kind === "help" ||
    kind === "status"
  );
}

function createProcedureCommand(
  kind: ProcedureCommandKind,
): ProcedureCommand {
  return {
    kind,
    readOnly: false,
  } as ProcedureCommand;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled system command: ${String(value)}`);
}

function createSystemCommand(
  kind: SystemCommandKind,
  inputRaw: string,
): Command {
  switch (kind) {
    case "select":
      return { kind: "unknown", rawInput: inputRaw };

    case "start":
      return { kind: "start", readOnly: false };

    case "restart":
      return { kind: "restart", readOnly: false };

    case "quit":
      return { kind: "quit", readOnly: false };

    case "help":
      return { kind: "help", readOnly: true };

    case "status":
      return { kind: "status", readOnly: true };

    case "debug":
      return { kind: "debug", readOnly: true };

    case "view_scorecard":
      return { kind: "view_scorecard", readOnly: false };

    default:
      return assertNever(kind);
  }
}

// Parser only labels intent.
// It does not decide legitimacy.
export function parseCommand(inputRaw: string): Command {
  const trimmed = inputRaw.trim();
  const lower = trimmed.toLowerCase();

  if (lower.length === 0) {
    return { kind: "unknown", rawInput: inputRaw };
  }

  const normalizedFullCommand = lower.replace(/\s+/g, "_");
  const fullCommandMatched = Boolean(
    COMMAND_ALIASES[lower] || lookupCommandDef(normalizedFullCommand),
  );

  const separatedParts = lower
    .split(/\s*[-/|,]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (
    !fullCommandMatched &&
    (
      containsStructuredTechnicalFragment(lower) ||
      separatedParts.some(containsStructuredTechnicalFragment)
    )
  ) {
    return { kind: "unknown", rawInput: inputRaw };
  }

  const matchedPart = fullCommandMatched
    ? lower
    : separatedParts.find(
        (part) =>
          COMMAND_ALIASES[part] || lookupCommandDef(part.replace(/\s+/g, "_")),
      );

  const normalizedLower = matchedPart ?? lower;
  const aliasedLower = COMMAND_ALIASES[normalizedLower] ?? normalizedLower;

  // Split into: verb + rest
  const [verb, ...rest] = aliasedLower.split(/\s+/);
  const normalizedArgs = rest.join("_");

  // Special-case: select accepts a multi-word scenario name and normalizes it
  if (verb === "select") {
    const scenario_id = normalizedArgs;
    if (!scenario_id) {
      return { kind: "unknown", rawInput: inputRaw };
    }
    return { kind: "select", readOnly: false, scenario_id };
  }

  // For non-select commands, normalize the full input so
  // "confirm reset" becomes "confirm_reset"
  const normalizedVerb = aliasedLower.replace(/\s+/g, "_");

  if (isInvestigationCommandKind(normalizedVerb)) {
    return {
      kind: normalizedVerb,
      readOnly: false,
    };
  }

  const verbKind = lookupCommandDef(normalizedVerb);

  if (!verbKind) {
    return { kind: "unknown", rawInput: inputRaw };
  }

  // Every catalog procedure currently has the same command shape.
  // Procedure identity and eligibility come from procedureCatalog.ts.

  if (isProcedureCommandKind(verbKind)) {
    return createProcedureCommand(verbKind);
  }

  if (isSystemCommandKind(verbKind)) {
    return createSystemCommand(verbKind, inputRaw);
  }

  return { kind: "unknown", rawInput: inputRaw };
}