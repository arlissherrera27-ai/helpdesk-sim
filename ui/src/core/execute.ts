import type { ExecutionPlan, SimState, StatePatch } from "./types";
import {
  getScenarioDefaults,
  getScenarioProcedureCommands,
  getSuccessfulScenarioProcedureCount,
} from "./scenarioRegistry";

function assertNever(value: never): never {
  throw new Error(
    `[EXECUTE INVARIANT] Unhandled execution plan: ${
      (value as ExecutionPlan).kind
    }`
  );
}

type ScenarioFacts = NonNullable<SimState["scenarioFacts"]>;
type ScenarioFactKind = ScenarioFacts["kind"];

type ScenarioFactsFor<
  Kind extends ScenarioFactKind
> = Extract<ScenarioFacts, { kind: Kind }>;

function getScenarioFacts<
  Kind extends ScenarioFactKind
>(
  state: SimState,
  scenarioKind: Kind
): ScenarioFactsFor<Kind> | null {
  const facts = state.scenarioFacts;

  if (!facts || facts.kind !== scenarioKind) {
    return null;
  }

  return facts as ScenarioFactsFor<Kind>;
}

function wrongScenarioError(
  code: string,
  message: string,
  failingCommand: string
): StatePatch {
  return {
    error: {
      code,
      message,
      failingCommand,
    },
  };
}

const DHCP_SCENARIO_ID = "dhcp_apipa_troubleshooting";
const DNS_SCENARIO_ID = "dns_lookup_website_not_opening";
const PRINTER_SCENARIO_ID = "network_printer_not_printing";
const TCP_SCENARIO_ID = "tcp_port_connectivity";
const ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID = "active_directory_locked_employee_account";
const ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID = "active_network_connections_application_port_conflict";
const COMPUTER_RUNNING_SLOWLY_SCENARIO_ID = "computer_running_slowly_memory_leak";

function isExpectedDhcpProcedure(
  state: SimState,
  command: string
): boolean {
  if (
    state.scenario !== DHCP_SCENARIO_ID ||
    state.scenarioFacts?.kind !== DHCP_SCENARIO_ID
  ) {
    return false;
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function dhcpProcedureError(command: string): StatePatch {
  return wrongScenarioError(
    "DHCP_PROCEDURE_PREREQUISITE_FAILED",
    "The DHCP troubleshooting procedure is not authorized in the current state.",
    command
  );
}

function isExpectedDnsProcedure(
  state: SimState,
  command: string
): boolean {
  if (
    state.scenario !== DNS_SCENARIO_ID ||
    state.scenarioFacts?.kind !== DNS_SCENARIO_ID
  ) {
    return false;
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function isExpectedPrinterProcedure(state: SimState, command: string): boolean {
  if (
    state.scenario !== PRINTER_SCENARIO_ID ||
    state.scenarioFacts?.kind !== PRINTER_SCENARIO_ID
  ) {
    return false;
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function printerProcedureError(command: string): StatePatch {
  return wrongScenarioError(
    "PRINTER_PROCEDURE_PREREQUISITE_FAILED",
    "The network-printer troubleshooting procedure is not authorized in the current state.",
    command
  );
}

function isExpectedTcpProcedure(state: SimState, command: string): boolean {
  if (state.scenario !== TCP_SCENARIO_ID || state.scenarioFacts?.kind !== TCP_SCENARIO_ID) return false;
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function tcpProcedureError(command: string): StatePatch {
  return wrongScenarioError("TCP_PROCEDURE_PREREQUISITE_FAILED", "The TCP connectivity procedure is not authorized in the current state.", command);
}

function isExpectedActiveNetworkConnectionsProcedure(
  state: SimState,
  command: string,
): boolean {
  if (
    state.scenario !== ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID ||
    state.scenarioFacts?.kind !== ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID
  ) {
    return false;
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog,
  );

  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function activeNetworkConnectionsProcedureError(command: string): StatePatch {
  return wrongScenarioError(
    "ACTIVE_NETWORK_CONNECTIONS_PROCEDURE_PREREQUISITE_FAILED",
    "The Active Network Connections procedure is not authorized in the current state.",
    command,
  );
}

function isExpectedActiveDirectoryLockoutProcedure(
  state: SimState,
  command: string
): boolean {
  if (
    state.scenario !== ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID ||
    state.scenarioFacts?.kind !== ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID
  ) {
    return false;
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  return getScenarioProcedureCommands(state.scenario)[procedureIndex] === command;
}

function activeDirectoryLockoutProcedureError(command: string): StatePatch {
  return wrongScenarioError(
    "ACTIVE_DIRECTORY_LOCKOUT_PROCEDURE_PREREQUISITE_FAILED",
    "The Active Directory account-lockout procedure is not authorized in the current state.",
    command
  );
}

function dnsProcedureError(command: string): StatePatch {
  return wrongScenarioError(
    "DNS_PROCEDURE_PREREQUISITE_FAILED",
    "The DNS troubleshooting procedure is not authorized in the current state.",
    command
  );
}

function updateScenarioFacts<
  T extends ScenarioFacts
>(
  facts: T,
  updates: Partial<T>
): StatePatch {
  return {
    scenarioFacts: {
      ...facts,
      ...updates,
    },
    error: null,
  };
}

function completeScenario<
  T extends ScenarioFacts
>(
  facts: T,
  updates: Partial<T>
): StatePatch {
  return {
    scenarioFacts: {
      ...facts,
      ...updates,
    },
    result: {
      totalScore: 0,
      mistakes: 0,
      completion: "PASS",
    },
    executionState: "SCORECARD",
    error: null,
  };
}

// Executor: converts an authorized plan into a patch.
// No legitimacy decisions. No mutation here.
export function executePlan(
  state: SimState,
  plan: ExecutionPlan
): StatePatch {
  switch (plan.kind) {
    // --- SYSTEM / CONTROL PLANS --- //
    case "StartNewAttempt": {
      const nextNumber = (state.attempt?.number ?? 0) + 1;

      const scenarioId = state.previewScenario ?? state.scenario;
      const facts = scenarioId ? getScenarioDefaults(scenarioId) : null;

      return {
        newAttempt: { number: nextNumber },
        scenario: scenarioId,
        previewScenario: null,
        executionState: "RUNNING",
        error: null,
        result: null,
        scenarioFacts: facts,
        investigationTicket: null,
        assessmentIntegrity: "maintained",
        procedureHelpOpenedCount: 0,
        procedureHelpUsedDuring: [],
        evidence: [],
      };
    }

    case "SelectScenario": {
      return {
        previewScenario: plan.scenario_id,
        scenario: null,
        scenarioFacts: null,
        attempt: null,
        error: null,
        result: null,
        executionState: "LOBBY",
        evidence: [],
      };
    }

    // --- SHARED PLANS --- //
case "VerifyIdentity": {
  const facts = state.scenarioFacts;

  if (!facts || !("identity_verified" in facts)) {
    return wrongScenarioError(
      "VERIFY_IDENTITY_WRONG_SCENARIO",
      "That action is not available right now.",
      "verify_identity"
    );
  }

  if (facts.identity_verified) {
    return {
      error: {
        code: "VERIFY_IDENTITY_ALREADY_VERIFIED",
        message: "Identity already verified.",
        failingCommand: "verify_identity",
      },
    };
  }

  return updateScenarioFacts(facts, {
    identity_verified: true,
  });
}
   
    // --- ACCOUNT / ACCESS PLANS --- //

    // password_reset
    case "SendResetCode": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "password_reset" &&
      facts.kind !== "password_reset_recovery_email_never_arrives" &&
      facts.kind !== "password_reset_recovery_email_outdated"
    )
  ) {
    return wrongScenarioError(
      "SEND_RESET_CODE_WRONG_SCENARIO",
      "send_reset_code is only valid in password reset scenarios.",
      "send_reset_code"
    );
  }

  if (facts.identity_verified !== true) {
    return {
      error: {
        code: "SEND_RESET_CODE_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before sending reset code.",
        failingCommand: "send_reset_code",
      },
    };
  }

  if (facts.code_sent === true) {
    return {
      error: {
        code: "SEND_RESET_CODE_ALREADY_SENT",
        message: "Reset code already sent.",
        failingCommand: "send_reset_code",
      },
    };
  }

  return updateScenarioFacts(facts, {
    code_sent: true,
  });
}

    case "ResendResetCode": {
  const facts = getScenarioFacts(
    state,
    "password_reset_recovery_email_never_arrives"
  );

  if (!facts) {
    return wrongScenarioError(
      "RESEND_RESET_CODE_WRONG_SCENARIO",
      "resend_reset_code is only valid in the recovery email challenge.",
      "resend_reset_code"
    );
  }

  return updateScenarioFacts(facts, {
    email_arrived: true,
  });
}

case "VerifyAlternateContact": {
  const facts = getScenarioFacts(
    state,
    "password_reset_recovery_email_outdated"
  );

  if (!facts) {
    return wrongScenarioError(
      "VERIFY_ALTERNATE_CONTACT_WRONG_SCENARIO",
      "verify_alternate_contact is only valid in password_reset_recovery_email_outdated scenario.",
      "verify_alternate_contact"
    );
  }

  return updateScenarioFacts(facts, {
    alternate_contact_verified: true,
  });
}

case "UpdateRecoveryEmail": {
  const facts = getScenarioFacts(
    state,
    "password_reset_recovery_email_outdated"
  );

  if (!facts) {
    return wrongScenarioError(
      "UPDATE_RECOVERY_EMAIL_WRONG_SCENARIO",
      "update_recovery_email is only valid in password_reset_recovery_email_outdated scenario.",
      "update_recovery_email"
    );
  }

  return updateScenarioFacts(facts, {
    recovery_email_updated: true,
  });
}

    case "ConfirmReset": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "password_reset" &&
      facts.kind !== "password_reset_recovery_email_never_arrives" &&
      facts.kind !== "password_reset_recovery_email_outdated"
    )
  ) {
    return wrongScenarioError(
      "CONFIRM_RESET_WRONG_SCENARIO",
      "confirm_reset is only valid in password reset scenarios.",
      "confirm_reset"
    );
  }

  if (facts.identity_verified !== true) {
    return {
      error: {
        code: "CONFIRM_RESET_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before confirming reset.",
        failingCommand: "confirm_reset",
      },
    };
  }

  if (facts.code_sent !== true) {
    return {
      error: {
        code: "CONFIRM_RESET_CODE_NOT_SENT",
        message: "Must send reset code before confirming reset.",
        failingCommand: "confirm_reset",
      },
    };
  }

  if (facts.reset_done === true) {
    return {
      error: {
        code: "CONFIRM_RESET_ALREADY_DONE",
        message: "Reset already confirmed.",
        failingCommand: "confirm_reset",
      },
    };
  }

  return updateScenarioFacts(facts, {
    reset_done: true,
  });
}

    case "SetNewPassword": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "password_reset" &&
      facts.kind !== "password_reset_recovery_email_never_arrives" &&
      facts.kind !== "password_reset_recovery_email_outdated"
    )
  ) {
    return wrongScenarioError(
      "SET_NEW_PASSWORD_WRONG_SCENARIO",
      "set_new_password is only valid in password reset scenarios.",
      "set_new_password"
    );
  }

  if (facts.identity_verified !== true) {
    return {
      error: {
        code: "SET_NEW_PASSWORD_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before setting new password.",
        failingCommand: "set_new_password",
      },
    };
  }

  if (facts.code_sent !== true) {
    return {
      error: {
        code: "SET_NEW_PASSWORD_CODE_NOT_SENT",
        message: "Must send reset code before setting new password.",
        failingCommand: "set_new_password",
      },
    };
  }

  if (facts.reset_done !== true) {
    return {
      error: {
        code: "SET_NEW_PASSWORD_RESET_NOT_CONFIRMED",
        message: "Must confirm reset before setting new password.",
        failingCommand: "set_new_password",
      },
    };
  }

  if (facts.password_updated === true) {
    return {
      error: {
        code: "SET_NEW_PASSWORD_ALREADY_DONE",
        message: "New password has already been set.",
        failingCommand: "set_new_password",
      },
    };
  }

  return updateScenarioFacts(facts, {
    password_updated: true,
  });
}

case "TestSignIn": {
  const facts = state.scenarioFacts;

  if (!facts) {
    return wrongScenarioError(
      "TEST_SIGN_IN_NO_FACTS",
      "No scenario facts found.",
      "test_sign_in"
    );
  }

  if (
    facts.kind === "password_reset" ||
    facts.kind ===
      "password_reset_recovery_email_never_arrives" ||
    facts.kind ===
      "password_reset_recovery_email_outdated"
  ) {
    if (!facts.password_updated) {
      return {
        error: {
          code: "TEST_SIGN_IN_PASSWORD_NOT_UPDATED",
          message:
            "Must set new password before testing sign-in.",
          failingCommand: "test_sign_in",
        },
      };
    }

    return completeScenario(facts, {
      can_login_now: true,
    });
  }

  if (
    facts.kind ===
    "account_lockout_saved_credentials"
  ) {
    if (!facts.first_sign_in_attempted) {
      return updateScenarioFacts(facts, {
        first_sign_in_attempted: true,
        account_locked: true,
        can_login_now: false,
      });
    }

    if (
      !facts.saved_credentials_updated ||
      !facts.account_unlocked_after_fix
    ) {
      return {
        error: {
          code:
            "TEST_SIGN_IN_LOCKOUT_FIX_INCOMPLETE",
          message:
            "Must update the saved credentials and unlock the account again before the final sign-in test.",
          failingCommand: "test_sign_in",
        },
      };
    }

    return completeScenario(facts, {
      can_login_now: true,
    });
  }

  return wrongScenarioError(
    "TEST_SIGN_IN_WRONG_SCENARIO",
    "test_sign_in is not valid for this scenario.",
    "test_sign_in"
  );
}

// account_lockout

case "RequestUnlock": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "account_lockout" &&
      facts.kind !== "account_lockout_saved_credentials"
    )
  ) {
    return wrongScenarioError(
      "REQUEST_UNLOCK_WRONG_SCENARIO",
      "request_unlock is only valid in account lockout scenarios.",
      "request_unlock"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "REQUEST_UNLOCK_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before requesting unlock.",
        failingCommand: "request_unlock",
      },
    };
  }

  if (!facts.account_locked) {
    return {
      error: {
        code: "REQUEST_UNLOCK_ACCOUNT_NOT_LOCKED",
        message:
          "The account must be locked before another unlock can be requested.",
        failingCommand: "request_unlock",
      },
    };
  }

  if (facts.unlock_requested) {
    return {
      error: {
        code: "REQUEST_UNLOCK_ALREADY_REQUESTED",
        message: "Unlock already requested.",
        failingCommand: "request_unlock",
      },
    };
  }

  if (
    facts.kind === "account_lockout_saved_credentials" &&
    facts.first_sign_in_attempted &&
    !facts.saved_credentials_updated
  ) {
    return {
      error: {
        code:
          "REQUEST_UNLOCK_SAVED_CREDENTIALS_NOT_UPDATED",
        message:
          "Must identify and update the outdated saved credentials before requesting the second unlock.",
        failingCommand: "request_unlock",
      },
    };
  }

  return updateScenarioFacts(facts, {
    unlock_requested: true,
  });
}


case "ConfirmUnlock": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "account_lockout" &&
      facts.kind !== "account_lockout_saved_credentials"
    )
  ) {
    return wrongScenarioError(
      "CONFIRM_UNLOCK_WRONG_SCENARIO",
      "confirm_unlock is only valid in account lockout scenarios.",
      "confirm_unlock"
    );
  }

  if (!facts.unlock_requested) {
    return {
      error: {
        code: "CONFIRM_UNLOCK_NOT_REQUESTED",
        message:
          "Must request unlock before confirming.",
        failingCommand: "confirm_unlock",
      },
    };
  }

  if (facts.kind === "account_lockout") {
    return completeScenario(facts, {
      account_locked: false,
      unlock_requested: false,
      can_login_now: true,
    });
  }

  if (!facts.first_sign_in_attempted) {
    return updateScenarioFacts(facts, {
      account_locked: false,
      unlock_requested: false,
      account_unlocked_after_fix: false,
      can_login_now: false,
    });
  }

  if (!facts.saved_credentials_updated) {
    return {
      error: {
        code:
          "CONFIRM_UNLOCK_SAVED_CREDENTIALS_NOT_UPDATED",
        message:
          "Must update the outdated saved credentials before confirming the second unlock.",
        failingCommand: "confirm_unlock",
      },
    };
  }

  return updateScenarioFacts(facts, {
    account_locked: false,
    unlock_requested: false,
    account_unlocked_after_fix: true,
    can_login_now: false,
  });
}

case "ReviewFailedAuthenticationAttempts": {
  const facts = getScenarioFacts(
    state,
    "account_lockout_saved_credentials"
  );

  if (!facts) {
    return wrongScenarioError(
      "REVIEW_FAILED_AUTHENTICATION_ATTEMPTS_WRONG_SCENARIO",
      "review_failed_authentication_attempts is only valid in account_lockout_saved_credentials scenario.",
      "review_failed_authentication_attempts"
    );
  }

  return updateScenarioFacts(facts, {
    repeated_authentication_attempts_reviewed: true,
  });
}

case "UpdateSavedCredentials": {
  const facts = getScenarioFacts(
    state,
    "account_lockout_saved_credentials"
  );

  if (!facts) {
    return wrongScenarioError(
      "UPDATE_SAVED_CREDENTIALS_WRONG_SCENARIO",
      "update_saved_credentials is only valid in account_lockout_saved_credentials scenario.",
      "update_saved_credentials"
    );
  }

  return updateScenarioFacts(facts, {
    saved_credentials_updated: true,
    unlock_requested: false,
    account_locked: true,
    account_unlocked_after_fix: false,
    can_login_now: false,
  });
}

case "CheckLoginError": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveDirectoryLockoutProcedure(state, "check_login_error") ||
    !facts.identity_verified ||
    facts.login_error_checked
  ) {
    return activeDirectoryLockoutProcedureError("check_login_error");
  }
  return updateScenarioFacts(facts, { login_error_checked: true });
}

case "OpenActiveDirectory": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveDirectoryLockoutProcedure(state, "open_active_directory") ||
    !facts.login_error_checked ||
    facts.active_directory_opened
  ) {
    return activeDirectoryLockoutProcedureError("open_active_directory");
  }
  return updateScenarioFacts(facts, { active_directory_opened: true });
}

case "LocateUserAccount": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveDirectoryLockoutProcedure(state, "locate_user_account") ||
    !facts.active_directory_opened ||
    facts.user_account_located
  ) {
    return activeDirectoryLockoutProcedureError("locate_user_account");
  }
  return updateScenarioFacts(facts, { user_account_located: true });
}

case "CheckAccountStatus": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "check_account_status")) {
    return activeDirectoryLockoutProcedureError("check_account_status");
  }
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (procedureIndex === 4 && facts.user_account_located && !facts.account_status_checked) {
    return updateScenarioFacts(facts, { account_status_checked: true });
  }
  if (
    procedureIndex === 7 &&
    facts.account_unlocked &&
    facts.user_login_succeeded &&
    facts.recurring_lockout_triggered &&
    !facts.recurring_lockout_confirmed
  ) {
    return updateScenarioFacts(facts, { recurring_lockout_confirmed: true, account_locked: true });
  }
  return activeDirectoryLockoutProcedureError("check_account_status");
}

case "ReviewAccountLockoutEvents": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "review_account_lockout_events") || !facts.recurring_lockout_confirmed || facts.lockout_event_reviewed) {
    return activeDirectoryLockoutProcedureError("review_account_lockout_events");
  }
  return updateScenarioFacts(facts, { lockout_event_reviewed: true, caller_workstation_identified: true });
}

case "CheckWindowsCredentialManager": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "check_windows_credential_manager") || !facts.caller_workstation_identified || facts.outdated_credential_identified) {
    return activeDirectoryLockoutProcedureError("check_windows_credential_manager");
  }
  return updateScenarioFacts(facts, { outdated_credential_identified: true });
}

case "RemoveOutdatedCredential": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "remove_outdated_credential") || !facts.outdated_credential_identified || facts.outdated_credential_removed) {
    return activeDirectoryLockoutProcedureError("remove_outdated_credential");
  }
  return updateScenarioFacts(facts, { outdated_credential_present: false, outdated_credential_removed: true, recurring_authentication_stopped: true });
}

case "UnlockUserAccount": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "unlock_user_account") || !facts.account_enabled || !facts.account_locked) {
    return activeDirectoryLockoutProcedureError("unlock_user_account");
  }
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (procedureIndex === 5 && !facts.account_unlocked) {
    return updateScenarioFacts(facts, { account_locked: false, account_unlocked: true });
  }
  if (procedureIndex === 11 && facts.recurring_authentication_stopped && facts.recurring_lockout_confirmed && !facts.second_account_unlock_completed) {
    return updateScenarioFacts(facts, { account_locked: false, second_account_unlock_completed: true, account_unlocked: true });
  }
  return activeDirectoryLockoutProcedureError("unlock_user_account");
}

case "TestUserLogin": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "test_user_login") || facts.account_locked || !facts.account_enabled) {
    return activeDirectoryLockoutProcedureError("test_user_login");
  }
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (procedureIndex === 6 && facts.account_unlocked && !facts.user_login_succeeded) {
    return updateScenarioFacts(facts, { user_login_succeeded: true, recurring_lockout_triggered: true, account_locked: true });
  }
  if (procedureIndex === 12 && facts.second_account_unlock_completed && !facts.final_login_succeeded) {
    return updateScenarioFacts(facts, { final_login_succeeded: true });
  }
  return activeDirectoryLockoutProcedureError("test_user_login");
}

case "TestAffectedNetworkResource": {
  const facts = getScenarioFacts(state, ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID);
  if (!facts || !isExpectedActiveDirectoryLockoutProcedure(state, "test_affected_network_resource") || !facts.final_login_succeeded || facts.affected_network_resource_verified) {
    return activeDirectoryLockoutProcedureError("test_affected_network_resource");
  }
  return updateScenarioFacts(facts, { affected_network_resource_verified: true });
}

// vpn_access_issue

    // vpn_access_issue

    case "CheckVpnAccess": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "vpn_access_issue" &&
      facts.kind !== "vpn_mfa_dependency_missing" &&
      facts.kind !== "network_drive_vpn_required_first"
    )
  ) {
    return wrongScenarioError(
      "CHECK_VPN_ACCESS_WRONG_SCENARIO",
      "check_vpn_access is only valid in VPN scenarios.",
      "check_vpn_access"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_VPN_ACCESS_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before checking VPN access.",
        failingCommand: "check_vpn_access",
      },
    };
  }

  if (facts.vpn_access_checked) {
    return {
      error: {
        code: "CHECK_VPN_ACCESS_ALREADY_DONE",
        message: "VPN access already checked.",
        failingCommand: "check_vpn_access",
      },
    };
  }

  return updateScenarioFacts(facts, {
    vpn_access_checked: true,
  });
}

   case "EnableVpnAccess": {
  const facts = state.scenarioFacts;

    if (
    !facts ||
    (
      facts.kind !== "vpn_access_issue" &&
      facts.kind !== "network_drive_vpn_required_first"
    )
  ) {
    return wrongScenarioError(
      "ENABLE_VPN_WRONG_SCENARIO",
      "enable_vpn_access is only valid in VPN scenarios.",
      "enable_vpn_access"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "ENABLE_VPN_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before enabling VPN access.",
        failingCommand: "enable_vpn_access",
      },
    };
  }

  if (!facts.vpn_access_checked) {
    return {
      error: {
        code: "ENABLE_VPN_NOT_CHECKED",
        message: "Must check VPN access before enabling it.",
        failingCommand: "enable_vpn_access",
      },
    };
  }

  if (facts.vpn_access_enabled) {
    return {
      error: {
        code: "ENABLE_VPN_ALREADY_DONE",
        message: "VPN access already enabled.",
        failingCommand: "enable_vpn_access",
      },
    };
  }

  return updateScenarioFacts(facts, {
    vpn_access_enabled: true,
  });
}

   case "ConfirmConnection": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "vpn_access_issue" &&
      facts.kind !== "vpn_mfa_dependency_missing"
    )
  ) {
    return wrongScenarioError(
      "CONFIRM_CONNECTION_WRONG_SCENARIO",
      "confirm_connection is only valid in VPN access scenarios.",
      "confirm_connection"
    );
  }

  if (!facts.vpn_access_enabled) {
    return {
      error: {
        code: "CONFIRM_CONNECTION_NOT_READY",
        message: "Must enable VPN access before confirming connection.",
        failingCommand: "confirm_connection",
      },
    };
  }

  if (
    facts.kind === "vpn_mfa_dependency_missing" &&
    !facts.mfa_method_reset
  ) {
    return {
      error: {
        code: "CONFIRM_CONNECTION_MFA_NOT_RESET",
        message: "Must reset MFA before confirming connection.",
        failingCommand: "confirm_connection",
      },
    };
  }

  return completeScenario(facts, {
    can_connect_now: true,
  });
}

    // --- EMAIL PLANS --- //

    // email_not_sending
    case "CheckEmailStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_not_sending" &&
      facts.kind !== "email_not_sending_outbox" &&
      facts.kind !== "email_client_working_offline"
    )
  ) {
    return wrongScenarioError(
      "CHECK_EMAIL_STATUS_WRONG_SCENARIO",
      "check_email_status is only valid in email-not-sending scenarios.",
      "check_email_status"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_EMAIL_STATUS_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking email status.",
        failingCommand: "check_email_status",
      },
    };
  }

  if (facts.email_status_checked) {
    return {
      error: {
        code: "CHECK_EMAIL_STATUS_ALREADY_DONE",
        message: "Email status already checked.",
        failingCommand: "check_email_status",
      },
    };
  }

  return updateScenarioFacts(facts, {
    email_status_checked: true,
  });
}

case "CheckEmailConnectivity": {
  const facts = getScenarioFacts(
    state,
    "email_client_working_offline"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_EMAIL_CONNECTIVITY_WRONG_SCENARIO",
      "check_email_connectivity is only valid in the Outlook working-offline scenario.",
      "check_email_connectivity"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_EMAIL_CONNECTIVITY_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before checking email connectivity.",
        failingCommand: "check_email_connectivity",
      },
    };
  }

  if (facts.email_connectivity_checked) {
    return {
      error: {
        code: "CHECK_EMAIL_CONNECTIVITY_ALREADY_DONE",
        message: "Email connectivity already checked.",
        failingCommand: "check_email_connectivity",
      },
    };
  }

  return updateScenarioFacts(facts, {
    email_connectivity_checked: true,
  });
}

case "CheckWebmail": {
  const facts = getScenarioFacts(
    state,
    "email_client_working_offline"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_WEBMAIL_WRONG_SCENARIO",
      "check_webmail is only valid in the Outlook working-offline scenario.",
      "check_webmail"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_WEBMAIL_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before checking webmail.",
        failingCommand: "check_webmail",
      },
    };
  }

  if (facts.webmail_checked) {
    return {
      error: {
        code: "CHECK_WEBMAIL_ALREADY_DONE",
        message: "Webmail already checked.",
        failingCommand: "check_webmail",
      },
    };
  }

  return updateScenarioFacts(facts, {
    webmail_checked: true,
  });
}

case "CheckWorkOffline": {
  const facts = getScenarioFacts(
    state,
    "email_client_working_offline"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_WORK_OFFLINE_WRONG_SCENARIO",
      "check_work_offline is only valid in the Outlook working-offline scenario.",
      "check_work_offline"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_WORK_OFFLINE_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before checking Work Offline.",
        failingCommand: "check_work_offline",
      },
    };
  }

  if (facts.work_offline_checked) {
    return {
      error: {
        code: "CHECK_WORK_OFFLINE_ALREADY_DONE",
        message: "Work Offline status already checked.",
        failingCommand: "check_work_offline",
      },
    };
  }

  return updateScenarioFacts(facts, {
    work_offline_checked: true,
    work_offline_enabled: true,
  });
}

case "DisableWorkOffline": {
  const facts = getScenarioFacts(
    state,
    "email_client_working_offline"
  );

  if (!facts) {
    return wrongScenarioError(
      "DISABLE_WORK_OFFLINE_WRONG_SCENARIO",
      "disable_work_offline is only valid in the Outlook working-offline scenario.",
      "disable_work_offline"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "DISABLE_WORK_OFFLINE_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before disabling Work Offline.",
        failingCommand: "disable_work_offline",
      },
    };
  }

  if (!facts.work_offline_checked) {
    return {
      error: {
        code: "DISABLE_WORK_OFFLINE_NOT_CHECKED",
        message: "Must check Work Offline before disabling it.",
        failingCommand: "disable_work_offline",
      },
    };
  }

  if (!facts.work_offline_enabled) {
    return {
      error: {
        code: "DISABLE_WORK_OFFLINE_ALREADY_DISABLED",
        message: "Work Offline is already disabled.",
        failingCommand: "disable_work_offline",
      },
    };
  }

  return updateScenarioFacts(facts, {
    work_offline_enabled: false,
    work_offline_disabled: true,
  });
}

case "TestEmail": {
  const facts = getScenarioFacts(
    state,
    "email_client_working_offline"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_EMAIL_WRONG_SCENARIO",
      "test_email is only valid in the Outlook working-offline scenario.",
      "test_email"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "TEST_EMAIL_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before testing email.",
        failingCommand: "test_email",
      },
    };
  }

  if (!facts.work_offline_disabled || facts.work_offline_enabled !== false) {
    return {
      error: {
        code: "TEST_EMAIL_WORK_OFFLINE_NOT_DISABLED",
        message: "Work Offline must be disabled before testing the mailbox.",
        failingCommand: "test_email",
      },
    };
  }

  return completeScenario(facts, {
    can_send_and_receive_email: true,
  });
}

case "EnableEmailClient": {
  const facts = getScenarioFacts(
    state,
    "email_not_sending"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_EMAIL_CLIENT_WRONG_SCENARIO",
      "enable_email_client is only valid in email_not_sending scenario.",
      "enable_email_client"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "ENABLE_EMAIL_CLIENT_IDENTITY_NOT_VERIFIED",
        message: "Must verify identity before enabling email client.",
        failingCommand: "enable_email_client",
      },
    };
  }

  if (!facts.email_status_checked) {
    return {
      error: {
        code: "ENABLE_EMAIL_CLIENT_STATUS_NOT_CHECKED",
        message: "Must check email status before enabling email client.",
        failingCommand: "enable_email_client",
      },
    };
  }

  if (facts.email_client_online) {
    return {
      error: {
        code: "ENABLE_EMAIL_CLIENT_ALREADY_ONLINE",
        message: "Email client is already online.",
        failingCommand: "enable_email_client",
      },
    };
  }

  return updateScenarioFacts(facts, {
    email_client_online: true,
  });
}

case "CheckOutbox": {
  const facts = getScenarioFacts(
    state,
    "email_not_sending_outbox"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_OUTBOX_WRONG_SCENARIO",
      "check_outbox is only valid in the stuck-Outbox email scenario.",
      "check_outbox"
    );
  }

  if (!facts.first_send_test_completed) {
    return {
      error: {
        code: "CHECK_OUTBOX_SEND_TEST_NOT_COMPLETED",
        message:
          "Must reproduce the email send failure before checking the Outbox.",
        failingCommand: "check_outbox",
      },
    };
  }

  if (facts.outbox_checked) {
    return {
      error: {
        code: "CHECK_OUTBOX_ALREADY_DONE",
        message: "The Outbox has already been checked.",
        failingCommand: "check_outbox",
      },
    };
  }

  return updateScenarioFacts(facts, {
    outbox_checked: true,
  });
}

case "SendStuckOutboxEmail": {
  const facts = getScenarioFacts(
    state,
    "email_not_sending_outbox"
  );

  if (!facts) {
    return wrongScenarioError(
      "SEND_STUCK_OUTBOX_EMAIL_WRONG_SCENARIO",
      "send_stuck_outbox_email is only valid in the stuck-Outbox email scenario.",
      "send_stuck_outbox_email"
    );
  }

  if (!facts.outbox_checked) {
    return {
      error: {
        code: "SEND_STUCK_OUTBOX_EMAIL_NOT_CHECKED",
        message:
          "Must check the Outbox before releasing the stuck message.",
        failingCommand: "send_stuck_outbox_email",
      },
    };
  }

  if (facts.stuck_outbox_email_sent) {
    return {
      error: {
        code: "SEND_STUCK_OUTBOX_EMAIL_ALREADY_DONE",
        message:
          "The stuck Outbox message has already been sent.",
        failingCommand: "send_stuck_outbox_email",
      },
    };
  }

  return updateScenarioFacts(facts, {
    stuck_outbox_email_sent: true,
  });
}

case "SendTestEmail": {
  const facts = state.scenarioFacts;

  if (!facts) {
    return wrongScenarioError(
      "SEND_TEST_EMAIL_NO_FACTS",
      "No scenario facts found.",
      "send_test_email"
    );
  }

  if (facts.kind === "email_not_sending") {
    if (!facts.email_client_online) {
      return {
        error: {
          code: "SEND_TEST_EMAIL_CLIENT_OFFLINE",
          message:
            "Must enable email client before sending test email.",
          failingCommand: "send_test_email",
        },
      };
    }

    return completeScenario(facts, {
      can_send_email: true,
    });
  }

  if (facts.kind === "email_not_sending_outbox") {
    if (!facts.email_status_checked) {
      return {
        error: {
          code: "SEND_TEST_EMAIL_STATUS_NOT_CHECKED",
          message:
            "Must check email status before sending a test email.",
          failingCommand: "send_test_email",
        },
      };
    }

    if (!facts.first_send_test_completed) {
      return updateScenarioFacts(facts, {
        first_send_test_completed: true,
        can_send_email: false,
      });
    }

    if (!facts.stuck_outbox_email_sent) {
      return {
        error: {
          code: "SEND_TEST_EMAIL_OUTBOX_FIX_INCOMPLETE",
          message:
            "Must check the Outbox and release the stuck message before the final test email.",
          failingCommand: "send_test_email",
        },
      };
    }

    return completeScenario(facts, {
      can_send_email: true,
    });
  }

  if (facts.kind === "not_receiving_email") {
  if (!facts.email_client_resynced) {
    return {
      error: {
        code: "SEND_TEST_EMAIL_SYNC_NOT_COMPLETED",
        message:
          "Must sync the mailbox before testing incoming email.",
        failingCommand: "send_test_email",
      },
    };
  }

  return completeScenario(facts, {
    can_receive_email: true,
  });
}

if (
  facts.kind ===
  "not_receiving_email_inbox_rule_redirecting"
) {
  if (!facts.email_client_resynced) {
    return {
      error: {
        code: "SEND_TEST_EMAIL_SYNC_NOT_COMPLETED",
        message:
          "Must sync the mailbox before testing incoming email.",
        failingCommand: "send_test_email",
      },
    };
  }

  if (!facts.first_receive_test_completed) {
    return updateScenarioFacts(facts, {
      first_receive_test_completed: true,
      can_receive_email: false,
    });
  }

  if (!facts.filter_disabled) {
    return {
      error: {
        code: "SEND_TEST_EMAIL_RULE_STILL_ACTIVE",
        message:
          "Must resolve the inbox rule before the final incoming email test.",
        failingCommand: "send_test_email",
      },
    };
  }

  return completeScenario(facts, {
    can_receive_email: true,
  });
}

  if (
    facts.kind === "mailbox_full" ||
    facts.kind ===
      "mailbox_full_archive_policy_not_applied"
  ) {
    if (!facts.old_emails_archived) {
      return {
        error: {
          code: "SEND_TEST_EMAIL_MAILBOX_STILL_FULL",
          message:
            "Must archive old emails before testing email delivery.",
          failingCommand: "send_test_email",
        },
      };
    }

    return completeScenario(facts, {
      mailbox_receiving_email: true,
    });
  }

  if (facts.kind === "attachment_too_large") {
    if (!facts.attachment_compressed) {
      return {
        error: {
          code: "SEND_TEST_EMAIL_ATTACHMENT_NOT_COMPRESSED",
          message: "Must compress attachment before sending test email.",
          failingCommand: "send_test_email",
        },
      };
    }

    return completeScenario(facts, {
      test_email_sent: true,
    });
  }

  return wrongScenarioError(
    "SEND_TEST_EMAIL_WRONG_SCENARIO",
    "send_test_email is not valid for this scenario.",
    "send_test_email"
  );
}

// mailbox_full
case "CheckMailboxStorage": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "mailbox_full" &&
      facts.kind !==
        "mailbox_full_archive_policy_not_applied"
    )
  ) {
    return wrongScenarioError(
      "CHECK_MAILBOX_STORAGE_WRONG_SCENARIO",
      "check_mailbox_storage is only valid in mailbox-full scenarios.",
      "check_mailbox_storage"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_MAILBOX_STORAGE_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking mailbox storage.",
        failingCommand: "check_mailbox_storage",
      },
    };
  }

  if (facts.mailbox_storage_checked) {
    return {
      error: {
        code: "CHECK_MAILBOX_STORAGE_ALREADY_DONE",
        message: "Mailbox storage has already been checked.",
        failingCommand: "check_mailbox_storage",
      },
    };
  }

  return updateScenarioFacts(facts, {
    mailbox_storage_checked: true,
  });
}

case "CheckArchivePolicy": {
  const facts = getScenarioFacts(
    state,
    "mailbox_full_archive_policy_not_applied"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_ARCHIVE_POLICY_WRONG_SCENARIO",
      "check_archive_policy is only valid in the archive-policy mailbox challenge.",
      "check_archive_policy"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_ARCHIVE_POLICY_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking the archive policy.",
        failingCommand: "check_archive_policy",
      },
    };
  }

  if (!facts.mailbox_storage_checked) {
    return {
      error: {
        code: "CHECK_ARCHIVE_POLICY_STORAGE_NOT_CHECKED",
        message:
          "Must check mailbox storage before checking the archive policy.",
        failingCommand: "check_archive_policy",
      },
    };
  }

  if (facts.archive_policy_checked) {
    return {
      error: {
        code: "CHECK_ARCHIVE_POLICY_ALREADY_DONE",
        message: "The archive policy has already been checked.",
        failingCommand: "check_archive_policy",
      },
    };
  }

  return updateScenarioFacts(facts, {
    archive_policy_checked: true,
  });
}

case "ApplyArchivePolicy": {
  const facts = getScenarioFacts(
    state,
    "mailbox_full_archive_policy_not_applied"
  );

  if (!facts) {
    return wrongScenarioError(
      "APPLY_ARCHIVE_POLICY_WRONG_SCENARIO",
      "apply_archive_policy is only valid in the archive-policy mailbox challenge.",
      "apply_archive_policy"
    );
  }

  if (!facts.archive_policy_checked) {
    return {
      error: {
        code: "APPLY_ARCHIVE_POLICY_NOT_CHECKED",
        message:
          "Must check the archive policy before applying it.",
        failingCommand: "apply_archive_policy",
      },
    };
  }

  if (facts.archive_policy_applied) {
    return {
      error: {
        code: "APPLY_ARCHIVE_POLICY_ALREADY_DONE",
        message: "The archive policy has already been applied.",
        failingCommand: "apply_archive_policy",
      },
    };
  }

  return updateScenarioFacts(facts, {
    archive_policy_applied: true,
  });
}

case "ArchiveOldEmails": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "mailbox_full" &&
      facts.kind !==
        "mailbox_full_archive_policy_not_applied"
    )
  ) {
    return wrongScenarioError(
      "ARCHIVE_OLD_EMAILS_WRONG_SCENARIO",
      "archive_old_emails is only valid in mailbox-full scenarios.",
      "archive_old_emails"
    );
  }

  if (!facts.mailbox_storage_checked) {
    return {
      error: {
        code: "ARCHIVE_OLD_EMAILS_STORAGE_NOT_CHECKED",
        message:
          "Must check mailbox storage before archiving old emails.",
        failingCommand: "archive_old_emails",
      },
    };
  }

  if (
    facts.kind ===
      "mailbox_full_archive_policy_not_applied" &&
    !facts.archive_policy_applied
  ) {
    return {
      error: {
        code: "ARCHIVE_OLD_EMAILS_POLICY_NOT_APPLIED",
        message:
          "The archive policy must be applied before old emails can be archived.",
        failingCommand: "archive_old_emails",
      },
    };
  }

  if (facts.old_emails_archived) {
    return {
      error: {
        code: "ARCHIVE_OLD_EMAILS_ALREADY_DONE",
        message: "Old emails have already been archived.",
        failingCommand: "archive_old_emails",
      },
    };
  }

  return updateScenarioFacts(facts, {
    old_emails_archived: true,
  });
}

// shared_mailbox_missing

case "CheckSharedMailboxMembership": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "shared_mailbox_missing" &&
      facts.kind !==
        "shared_mailbox_outlook_profile_not_updated" &&
      facts.kind !==
        "shared_mailbox_automapping_missing"
    )
  ) {
    return wrongScenarioError(
      "CHECK_SHARED_MAILBOX_MEMBERSHIP_WRONG_SCENARIO",
      "check_shared_mailbox_membership is only valid in shared mailbox scenarios.",
      "check_shared_mailbox_membership"
    );
  }

  return updateScenarioFacts(facts, {
    shared_mailbox_membership_checked: true,
  });
}

case "CheckSharedMailboxAutomapping": {
  const facts = getScenarioFacts(
    state,
    "shared_mailbox_automapping_missing"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_SHARED_MAILBOX_AUTOMAPPING_WRONG_SCENARIO",
      "check_shared_mailbox_automapping is only valid in the shared mailbox auto-mapping challenge.",
      "check_shared_mailbox_automapping"
    );
  }

  if (!facts.shared_mailbox_access_tested) {
    return {
      error: {
        code:
          "CHECK_SHARED_MAILBOX_AUTOMAPPING_ACCESS_NOT_TESTED",
        message:
          "Must test shared mailbox access before checking auto-mapping.",
        failingCommand:
          "check_shared_mailbox_automapping",
      },
    };
  }

  return updateScenarioFacts(facts, {
    shared_mailbox_automapping_checked: true,
  });
}

case "EnableSharedMailboxAutomapping": {
  const facts = getScenarioFacts(
    state,
    "shared_mailbox_automapping_missing"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_SHARED_MAILBOX_AUTOMAPPING_WRONG_SCENARIO",
      "enable_shared_mailbox_automapping is only valid in the shared mailbox auto-mapping challenge.",
      "enable_shared_mailbox_automapping"
    );
  }

  if (!facts.shared_mailbox_automapping_checked) {
    return {
      error: {
        code:
          "ENABLE_SHARED_MAILBOX_AUTOMAPPING_NOT_CHECKED",
        message:
          "Must check shared mailbox auto-mapping before enabling it.",
        failingCommand:
          "enable_shared_mailbox_automapping",
      },
    };
  }

  return updateScenarioFacts(facts, {
    shared_mailbox_automapping_enabled: true,
  });
}

case "GrantSharedMailboxAccess": {
  const facts = getScenarioFacts(
    state,
    "shared_mailbox_missing"
  );

  if (!facts) {
    return wrongScenarioError(
      "GRANT_SHARED_MAILBOX_ACCESS_WRONG_SCENARIO",
      "grant_shared_mailbox_access is only valid in shared_mailbox_missing scenario.",
      "grant_shared_mailbox_access"
    );
  }

  return updateScenarioFacts(facts, {
    shared_mailbox_access_granted: true,
  });
}

case "CheckOutlookMailboxConfiguration": {
  const facts = getScenarioFacts(
    state,
    "shared_mailbox_outlook_profile_not_updated"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_OUTLOOK_MAILBOX_CONFIGURATION_WRONG_SCENARIO",
      "check_outlook_mailbox_configuration is only valid in the Outlook profile shared mailbox challenge.",
      "check_outlook_mailbox_configuration"
    );
  }

  if (!facts.shared_mailbox_access_tested) {
    return {
      error: {
        code:
          "CHECK_OUTLOOK_MAILBOX_CONFIGURATION_ACCESS_NOT_TESTED",
        message:
          "Must test shared mailbox access before checking the Outlook mailbox configuration.",
        failingCommand:
          "check_outlook_mailbox_configuration",
      },
    };
  }

  return updateScenarioFacts(facts, {
    outlook_mailbox_configuration_checked: true,
  });
}

case "AddSharedMailboxToOutlookProfile": {
  const facts = getScenarioFacts(
    state,
    "shared_mailbox_outlook_profile_not_updated"
  );

  if (!facts) {
    return wrongScenarioError(
      "ADD_SHARED_MAILBOX_TO_OUTLOOK_PROFILE_WRONG_SCENARIO",
      "add_shared_mailbox_to_outlook_profile is only valid in the Outlook profile shared mailbox challenge.",
      "add_shared_mailbox_to_outlook_profile"
    );
  }

  if (!facts.outlook_mailbox_configuration_checked) {
    return {
      error: {
        code:
          "ADD_SHARED_MAILBOX_TO_OUTLOOK_PROFILE_CONFIGURATION_NOT_CHECKED",
        message:
          "Must check the Outlook mailbox configuration before adding the shared mailbox.",
        failingCommand:
          "add_shared_mailbox_to_outlook_profile",
      },
    };
  }

  return updateScenarioFacts(facts, {
    shared_mailbox_added_to_outlook_profile: true,
  });
}

case "TestSharedMailboxAccess": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "shared_mailbox_missing" &&
      facts.kind !==
        "shared_mailbox_outlook_profile_not_updated" &&
      facts.kind !==
        "shared_mailbox_automapping_missing"
    )
  ) {
    return wrongScenarioError(
      "TEST_SHARED_MAILBOX_ACCESS_WRONG_SCENARIO",
      "test_shared_mailbox_access is only valid in shared mailbox scenarios.",
      "test_shared_mailbox_access"
    );
  }

  if (facts.kind === "shared_mailbox_missing") {
    return completeScenario(facts, {
      shared_mailbox_working: true,
    });
  }

  if (!facts.shared_mailbox_access_tested) {
    return updateScenarioFacts(facts, {
      shared_mailbox_access_tested: true,
      shared_mailbox_working: false,
    });
  }

  if (
    facts.kind ===
    "shared_mailbox_outlook_profile_not_updated"
  ) {
    if (!facts.shared_mailbox_added_to_outlook_profile) {
      return {
        error: {
          code:
            "TEST_SHARED_MAILBOX_ACCESS_PROFILE_NOT_UPDATED",
          message:
            "The shared mailbox must be added to the Outlook profile before access can be verified.",
          failingCommand:
            "test_shared_mailbox_access",
        },
      };
    }

    return completeScenario(facts, {
      shared_mailbox_working: true,
    });
  }

  if (
    !facts.shared_mailbox_automapping_enabled ||
    !facts.application_restarted
  ) {
    return {
      error: {
        code:
          "TEST_SHARED_MAILBOX_ACCESS_AUTOMAPPING_FIX_INCOMPLETE",
        message:
          "Must enable shared mailbox auto-mapping and restart Outlook before the final access test.",
        failingCommand:
          "test_shared_mailbox_access",
      },
    };
  }

  return completeScenario(facts, {
    shared_mailbox_working: true,
  });
}

// attachment_too_large

case "CheckAttachmentSize": {
  const facts = getScenarioFacts(
    state,
    "attachment_too_large"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_ATTACHMENT_SIZE_WRONG_SCENARIO",
      "check_attachment_size is only valid in attachment_too_large scenario.",
      "check_attachment_size"
    );
  }

  return updateScenarioFacts(facts, {
    attachment_size_checked: true,
  });
}

case "CompressAttachment": {
  const facts = getScenarioFacts(
    state,
    "attachment_too_large"
  );

  if (!facts) {
    return wrongScenarioError(
      "COMPRESS_ATTACHMENT_WRONG_SCENARIO",
      "compress_attachment is only valid in attachment_too_large scenario.",
      "compress_attachment"
    );
  }

  return updateScenarioFacts(facts, {
    attachment_compressed: true,
  });
}

// email_client_not_syncing

case "CheckSyncSettings": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_client_not_syncing" &&
      facts.kind !==
        "email_client_not_syncing_cached_session_stuck" &&
      facts.kind !== "not_receiving_email" &&
      facts.kind !==
        "not_receiving_email_inbox_rule_redirecting"
    )
  ) {
    return wrongScenarioError(
      "CHECK_SYNC_SETTINGS_WRONG_SCENARIO",
      "check_sync_settings is only valid in email sync scenarios.",
      "check_sync_settings"
    );
  }

  return updateScenarioFacts(facts, {
    sync_settings_checked: true,
  });
}

case "ResyncEmailClient": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_client_not_syncing" &&
      facts.kind !==
        "email_client_not_syncing_cached_session_stuck" &&
      facts.kind !== "not_receiving_email" &&
      facts.kind !==
        "not_receiving_email_inbox_rule_redirecting"
    )
  ) {
    return wrongScenarioError(
      "RESYNC_EMAIL_CLIENT_WRONG_SCENARIO",
      "resync_email_client is only valid in email sync scenarios.",
      "resync_email_client"
    );
  }

  return updateScenarioFacts(facts, {
    email_client_resynced: true,
  });
}

case "TestEmailSync": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_client_not_syncing" &&
      facts.kind !==
        "email_client_not_syncing_cached_session_stuck"
    )
  ) {
    return wrongScenarioError(
      "TEST_EMAIL_SYNC_WRONG_SCENARIO",
      "test_email_sync is only valid in email sync scenarios.",
      "test_email_sync"
    );
  }

  return completeScenario(facts, {
    email_sync_working: true,
  });
}

// email_login_issue

case "CheckEmailLoginStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_login_issue" &&
      facts.kind !==
        "email_login_cached_credentials" &&
      facts.kind !==
        "email_client_not_syncing_cached_session_stuck"
    )
  ) {
    return wrongScenarioError(
      "CHECK_EMAIL_LOGIN_STATUS_WRONG_SCENARIO",
      "check_email_login_status is only valid in email login and session scenarios.",
      "check_email_login_status"
    );
  }

  return updateScenarioFacts(facts, {
    email_login_checked: true,
  });
}

case "CheckSavedEmailCredentials": {
  const facts = getScenarioFacts(
    state,
    "email_login_cached_credentials"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_SAVED_EMAIL_CREDENTIALS_WRONG_SCENARIO",
      "check_saved_email_credentials is only valid in the cached email credentials scenario.",
      "check_saved_email_credentials"
    );
  }

  if (!facts.first_email_login_tested) {
    return {
      error: {
        code:
          "CHECK_SAVED_EMAIL_CREDENTIALS_LOGIN_NOT_TESTED",
        message:
          "Must reproduce the email login failure before checking saved email credentials.",
        failingCommand:
          "check_saved_email_credentials",
      },
    };
  }

  return updateScenarioFacts(facts, {
    saved_email_credentials_checked: true,
  });
}

case "UpdateSavedEmailCredentials": {
  const facts = getScenarioFacts(
    state,
    "email_login_cached_credentials"
  );

  if (!facts) {
    return wrongScenarioError(
      "UPDATE_SAVED_EMAIL_CREDENTIALS_WRONG_SCENARIO",
      "update_saved_email_credentials is only valid in the cached email credentials scenario.",
      "update_saved_email_credentials"
    );
  }

  if (!facts.saved_email_credentials_checked) {
    return {
      error: {
        code:
          "UPDATE_SAVED_EMAIL_CREDENTIALS_NOT_CHECKED",
        message:
          "Must check the saved email credentials before updating them.",
        failingCommand:
          "update_saved_email_credentials",
      },
    };
  }

  return updateScenarioFacts(facts, {
    saved_email_credentials_updated: true,
  });
}

case "ResetEmailSession": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_login_issue" &&
      facts.kind !==
        "email_client_not_syncing_cached_session_stuck"
    )
  ) {
    return wrongScenarioError(
      "RESET_EMAIL_SESSION_WRONG_SCENARIO",
      "reset_email_session is only valid in email session scenarios.",
      "reset_email_session"
    );
  }

  return updateScenarioFacts(facts, {
    email_session_reset: true,
  });
}

case "TestEmailLogin": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "email_login_issue" &&
      facts.kind !==
        "email_login_cached_credentials"
    )
  ) {
    return wrongScenarioError(
      "TEST_EMAIL_LOGIN_WRONG_SCENARIO",
      "test_email_login is only valid in supported email login scenarios.",
      "test_email_login"
    );
  }

  if (facts.kind === "email_login_issue") {
    return completeScenario(facts, {
      email_login_working: true,
    });
  }

  if (!facts.first_email_login_tested) {
    return updateScenarioFacts(facts, {
      first_email_login_tested: true,
      email_login_working: false,
    });
  }

  if (!facts.saved_email_credentials_updated) {
    return {
      error: {
        code:
          "TEST_EMAIL_LOGIN_CREDENTIAL_FIX_INCOMPLETE",
        message:
          "Must check and update the saved email credentials before the final login test.",
        failingCommand: "test_email_login",
      },
    };
  }

  return completeScenario(facts, {
    email_login_working: true,
  });
}

// not_receiving_email

case "CheckInboxFilters": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
  facts.kind !==
    "not_receiving_email_inbox_rule_redirecting" &&
  facts.kind !==
    "password_reset_recovery_email_never_arrives"
)
  ) {
    return wrongScenarioError(
      "CHECK_INBOX_FILTERS_WRONG_SCENARIO",
      "check_inbox_filters is only valid in inbox filter scenarios.",
      "check_inbox_filters"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_INBOX_FILTERS_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking inbox filters.",
        failingCommand: "check_inbox_filters",
      },
    };
  }

  return updateScenarioFacts(facts, {
    inbox_filter_checked: true,
  });
}

case "DisableInboxFilter": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !==
        "not_receiving_email_inbox_rule_redirecting" &&
      facts.kind !==
        "password_reset_recovery_email_never_arrives"
    )
  ) {
    return wrongScenarioError(
      "DISABLE_INBOX_FILTER_WRONG_SCENARIO",
      "disable_inbox_filter is only valid in inbox filter scenarios.",
      "disable_inbox_filter"
    );
  }

  if (
    facts.kind ===
      "not_receiving_email_inbox_rule_redirecting" &&
    !facts.inbox_filter_checked
  ) {
    return {
      error: {
        code: "DISABLE_INBOX_FILTER_NOT_CHECKED",
        message:
          "Must check inbox filters before disabling the filter.",
        failingCommand: "disable_inbox_filter",
      },
    };
  }

  if (
    facts.kind ===
      "password_reset_recovery_email_never_arrives" &&
    !facts.inbox_filter_checked
  ) {
    return {
      error: {
        code: "DISABLE_INBOX_FILTER_NOT_CHECKED",
        message:
          "Must check inbox filters before disabling the filter.",
        failingCommand: "disable_inbox_filter",
      },
    };
  }

  if (
    facts.kind ===
      "not_receiving_email_inbox_rule_redirecting"
  ) {
    return updateScenarioFacts(facts, {
      inbox_filter_enabled: false,
      filter_disabled: true,
    });
  }

  return updateScenarioFacts(facts, {
    inbox_filter_enabled: false,
  });
}

// --- NETWORK / CONNECTIVITY PLANS --- //

case "CheckApplicationError": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "check_application_error") || !facts.identity_verified || facts.application_error_checked) return tcpProcedureError("check_application_error");
  return updateScenarioFacts(facts, { application_error_checked: true });
}

case "OpenCompanyReportingTool": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (!facts || !isExpectedActiveNetworkConnectionsProcedure(state, "open_company_reporting_tool")) {
    return activeNetworkConnectionsProcedureError("open_company_reporting_tool");
  }
  if (
    procedureIndex === 1 &&
    facts.identity_verified &&
    !facts.application_startup_failure_reproduced
  ) {
    return updateScenarioFacts(facts, {
      application_startup_failure_reproduced: true,
    });
  }
  if (
    procedureIndex === 8 &&
    facts.conflicting_listener_absence_verified &&
    !facts.company_reporting_tool_running
  ) {
    return updateScenarioFacts(facts, {
      company_reporting_tool_running: true,
    });
  }
  return activeNetworkConnectionsProcedureError("open_company_reporting_tool");
}

case "OpenReportingConfigIni": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "open_reporting_config_ini") ||
    !facts.application_startup_failure_reproduced ||
    facts.reporting_configuration_inspected
  ) {
    return activeNetworkConnectionsProcedureError("open_reporting_config_ini");
  }
  return updateScenarioFacts(facts, {
    reporting_configuration_inspected: true,
  });
}

case "InspectTcp8080Listener": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (!facts || !isExpectedActiveNetworkConnectionsProcedure(state, "inspect_tcp_8080_listener")) {
    return activeNetworkConnectionsProcedureError("inspect_tcp_8080_listener");
  }
  if (
    procedureIndex === 3 &&
    facts.reporting_configuration_inspected &&
    !facts.conflicting_listener_discovered
  ) {
    return updateScenarioFacts(facts, {
      conflicting_listener_discovered: true,
    });
  }
  if (
    procedureIndex === 7 &&
    facts.report_preview_tool_closed &&
    !facts.conflicting_listener_present &&
    !facts.conflicting_listener_absence_verified
  ) {
    return updateScenarioFacts(facts, {
      conflicting_listener_absence_verified: true,
    });
  }
  if (
    procedureIndex === 9 &&
    facts.company_reporting_tool_running &&
    !facts.reporting_listener_discovered
  ) {
    return updateScenarioFacts(facts, {
      reporting_listener_discovered: true,
    });
  }
  return activeNetworkConnectionsProcedureError("inspect_tcp_8080_listener");
}

case "IdentifyReportPreviewProcess": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "identify_report_preview_process") ||
    !facts.conflicting_listener_discovered ||
    facts.conflicting_process_identified
  ) {
    return activeNetworkConnectionsProcedureError("identify_report_preview_process");
  }
  return updateScenarioFacts(facts, {
    conflicting_process_identified: true,
  });
}

case "CheckReportPreviewTool": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "check_report_preview_tool") ||
    !facts.conflicting_process_identified ||
    facts.report_preview_tool_operational_status_checked
  ) {
    return activeNetworkConnectionsProcedureError("check_report_preview_tool");
  }
  return updateScenarioFacts(facts, {
    report_preview_tool_operational_status_checked: true,
    report_preview_tool_safe_to_close: true,
  });
}

case "CloseReportPreviewTool": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "close_report_preview_tool") ||
    !facts.report_preview_tool_operational_status_checked ||
    !facts.report_preview_tool_safe_to_close ||
    !facts.report_preview_tool_running ||
    facts.report_preview_tool_closed
  ) {
    return activeNetworkConnectionsProcedureError("close_report_preview_tool");
  }
  return updateScenarioFacts(facts, {
    report_preview_tool_running: false,
    report_preview_tool_closed: true,
    conflicting_listener_present: false,
  });
}

case "IdentifyCompanyReportingProcess": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "identify_company_reporting_process") ||
    !facts.reporting_listener_discovered ||
    facts.reporting_process_owner_verified
  ) {
    return activeNetworkConnectionsProcedureError("identify_company_reporting_process");
  }
  return updateScenarioFacts(facts, {
    reporting_process_owner_verified: true,
  });
}

case "TestCompanyReportingTool": {
  const facts = getScenarioFacts(state, ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedActiveNetworkConnectionsProcedure(state, "test_company_reporting_tool") ||
    !facts.company_reporting_tool_running ||
    !facts.reporting_process_owner_verified ||
    facts.reporting_functionality_verified
  ) {
    return activeNetworkConnectionsProcedureError("test_company_reporting_tool");
  }
  return updateScenarioFacts(facts, {
    reporting_functionality_verified: true,
  });
}

case "CheckPhysicalNetworkConnection": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "check_physical_network_connection") || !facts.application_error_checked || facts.physical_network_connection_checked) return tcpProcedureError("check_physical_network_connection");
  return updateScenarioFacts(facts, { physical_network_connection_checked: true });
}

case "CheckApplicationConnectionSettings": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "check_application_connection_settings") || !facts.network_status_checked || facts.application_connection_settings_checked) return tcpProcedureError("check_application_connection_settings");
  return updateScenarioFacts(facts, { application_connection_settings_checked: true });
}

case "PingApplicationServer": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "ping_application_server") || !facts.powershell_opened || !facts.app_connectivity_article_opened || facts.application_server_ping_succeeded) return tcpProcedureError("ping_application_server");
  return updateScenarioFacts(facts, { application_server_ping_succeeded: true });
}

case "OpenKbAppConnectivity": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "open_kb_app_connectivity") || !facts.knowledge_base_opened || facts.app_connectivity_article_opened) return tcpProcedureError("open_kb_app_connectivity");
  return updateScenarioFacts(facts, { app_connectivity_article_opened: true });
}

case "OpenPowerShell": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "open_powershell") || !facts.app_connectivity_article_opened || facts.powershell_opened) return tcpProcedureError("open_powershell");
  return updateScenarioFacts(facts, { powershell_opened: true });
}

case "TestTcpPort443": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "test_tcp_port_443") || !facts.application_server_ping_succeeded || facts.tcp_port_443_test_failed) return tcpProcedureError("test_tcp_port_443");
  return updateScenarioFacts(facts, { tcp_port_443_test_failed: true });
}

case "TestTcpPort8443": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "test_tcp_port_8443") || !facts.application_server_ping_succeeded || !facts.tcp_port_443_test_failed || facts.tcp_port_8443_test_succeeded) return tcpProcedureError("test_tcp_port_8443");
  return updateScenarioFacts(facts, { tcp_port_8443_test_succeeded: true });
}

case "CorrectApplicationPortConfiguration": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "correct_application_port_configuration") || !facts.tcp_port_443_test_failed || !facts.tcp_port_8443_test_succeeded || facts.application_port_configuration_corrected) return tcpProcedureError("correct_application_port_configuration");
  return updateScenarioFacts(facts, { application_port_configuration_corrected: true });
}

case "TestApplicationConnection": {
  const facts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (!facts || !isExpectedTcpProcedure(state, "test_application_connection") || !facts.application_port_configuration_corrected || !facts.tcp_port_8443_test_succeeded || facts.application_connection_verified) return tcpProcedureError("test_application_connection");
  return updateScenarioFacts(facts, { application_connection_verified: true });
}

case "ConfirmUserResolution": {
  const activeNetworkConnectionsFacts = getScenarioFacts(
    state,
    ACTIVE_NETWORK_CONNECTIONS_SCENARIO_ID,
  );
  if (activeNetworkConnectionsFacts) {
    if (
      !isExpectedActiveNetworkConnectionsProcedure(state, "confirm_user_resolution") ||
      !activeNetworkConnectionsFacts.reporting_functionality_verified ||
      activeNetworkConnectionsFacts.user_resolution_confirmed
    ) {
      return activeNetworkConnectionsProcedureError("confirm_user_resolution");
    }
    return completeScenario(activeNetworkConnectionsFacts, {
      user_resolution_confirmed: true,
    });
  }

  const tcpFacts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (tcpFacts) {
    if (!isExpectedTcpProcedure(state, "confirm_user_resolution") || !tcpFacts.application_connection_verified || tcpFacts.user_resolution_confirmed) {
      return tcpProcedureError("confirm_user_resolution");
    }
    return completeScenario(tcpFacts, { user_resolution_confirmed: true });
  }

  const activeDirectoryFacts = getScenarioFacts(
    state,
    ACTIVE_DIRECTORY_LOCKOUT_SCENARIO_ID
  );
  if (activeDirectoryFacts) {
    if (
      !isExpectedActiveDirectoryLockoutProcedure(state, "confirm_user_resolution") ||
      !activeDirectoryFacts.recurring_lockout_confirmed ||
      !activeDirectoryFacts.outdated_credential_removed ||
      !activeDirectoryFacts.second_account_unlock_completed ||
      !activeDirectoryFacts.final_login_succeeded ||
      !activeDirectoryFacts.affected_network_resource_verified ||
      activeDirectoryFacts.user_resolution_confirmed
    ) {
      return activeDirectoryLockoutProcedureError("confirm_user_resolution");
    }
    return completeScenario(activeDirectoryFacts, {
      user_resolution_confirmed: true,
    });
  }

  const printerFacts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !printerFacts ||
    !isExpectedPrinterProcedure(state, "confirm_user_resolution") ||
    !printerFacts.printer_port_configuration_corrected ||
    !printerFacts.queued_document_printed ||
    !printerFacts.windows_test_page_printed ||
    !printerFacts.printer_ping_succeeded ||
    printerFacts.user_resolution_confirmed
  ) {
    return printerProcedureError("confirm_user_resolution");
  }
  return completeScenario(printerFacts, { user_resolution_confirmed: true });
}

case "TestPrinting": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (!facts || !isExpectedPrinterProcedure(state, "test_printing") || !facts.identity_verified || facts.printing_tested) {
    return printerProcedureError("test_printing");
  }
  return updateScenarioFacts(facts, { printing_tested: true });
}

case "CheckPrintQueue": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (!facts || !isExpectedPrinterProcedure(state, "check_print_queue")) {
    return printerProcedureError("check_print_queue");
  }

  if (
    facts.printer_status_checked &&
    !facts.print_queue_checked &&
    !facts.queued_document_printed
  ) {
    return updateScenarioFacts(facts, { print_queue_checked: true });
  }
  if (
    facts.printer_port_configuration_corrected &&
    facts.printer_ping_succeeded &&
    facts.print_queue_checked &&
    !facts.queued_document_printed
  ) {
    return updateScenarioFacts(facts, {
      queued_document_printed: true,
      printer_offline: false,
    });
  }
  return printerProcedureError("check_print_queue");
}

case "CheckPrinterPort": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedPrinterProcedure(state, "check_printer_port") ||
    !facts.print_queue_checked ||
    !facts.printer_network_configuration_checked ||
    facts.printer_port_address === facts.printer_ipv4_address ||
    facts.printer_port_checked
  ) {
    return printerProcedureError("check_printer_port");
  }
  return updateScenarioFacts(facts, { printer_port_checked: true });
}

case "CheckPrinterNetworkConfiguration": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedPrinterProcedure(state, "check_printer_network_configuration") ||
    !facts.print_queue_checked ||
    facts.printer_network_configuration_checked
  ) {
    return printerProcedureError("check_printer_network_configuration");
  }
  return updateScenarioFacts(facts, { printer_network_configuration_checked: true });
}

case "CheckPrinterPhysicalStatus": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedPrinterProcedure(state, "check_printer_physical_status") ||
    !facts.printing_tested ||
    !facts.printer_ethernet_connected ||
    !facts.printer_network_link_active ||
    facts.printer_physical_status_checked
  ) {
    return printerProcedureError("check_printer_physical_status");
  }
  return updateScenarioFacts(facts, { printer_physical_status_checked: true });
}

case "CorrectPrinterPortConfiguration": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedPrinterProcedure(state, "correct_printer_port_configuration") ||
    !facts.printer_port_checked ||
    !facts.printer_ping_succeeded ||
    facts.printer_port_address === facts.printer_ipv4_address ||
    facts.printer_port_configuration_corrected
  ) {
    return printerProcedureError("correct_printer_port_configuration");
  }
  return updateScenarioFacts(facts, {
    printer_port_address: facts.printer_ipv4_address,
    printer_port_configuration_corrected: true,
  });
}

case "PingPrinter": {
  const facts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedPrinterProcedure(state, "ping_printer") ||
    !facts.command_prompt_opened ||
    !facts.printer_network_configuration_checked ||
    !facts.printer_port_checked ||
    facts.printer_port_address === facts.printer_ipv4_address ||
    facts.printer_ipv4_address !== "192.168.1.60" ||
    facts.printer_ping_succeeded
  ) {
    return printerProcedureError("ping_printer");
  }
  return updateScenarioFacts(facts, { printer_ping_succeeded: true });
}

case "OpenCommandPrompt": {
  const dhcpFacts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (dhcpFacts) {
  if (
    !isExpectedDhcpProcedure(state, "open_command_prompt") ||
    !dhcpFacts.identity_verified ||
    !dhcpFacts.network_status_checked ||
    dhcpFacts.command_prompt_opened
  ) {
    return dhcpProcedureError("open_command_prompt");
  }

    return updateScenarioFacts(dhcpFacts, {
      command_prompt_opened: true,
    });
  }

  const dnsFacts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (dnsFacts) {
  if (
    !isExpectedDnsProcedure(state, "open_command_prompt") ||
    !dnsFacts.identity_verified ||
    !dnsFacts.network_status_checked ||
    dnsFacts.command_prompt_opened
  ) {
    return dnsProcedureError("open_command_prompt");
  }

  return updateScenarioFacts(dnsFacts, {
    command_prompt_opened: true,
  });
  }

  const printerFacts = getScenarioFacts(state, PRINTER_SCENARIO_ID);
  if (
    !printerFacts ||
    !isExpectedPrinterProcedure(state, "open_command_prompt") ||
    !printerFacts.printer_port_checked ||
    printerFacts.command_prompt_opened
  ) {
    return printerProcedureError("open_command_prompt");
  }

  return updateScenarioFacts(printerFacts, {
    command_prompt_opened: true,
  });
}

case "Ipconfig": {
  const dhcpFacts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (dhcpFacts) {
    if (
      !isExpectedDhcpProcedure(state, "ipconfig") ||
      !dhcpFacts.command_prompt_opened ||
      dhcpFacts.ip_configuration_inspected ||
      dhcpFacts.ipv4_address !== "169.254.23.18" ||
      dhcpFacts.subnet_mask !== "255.255.0.0" ||
      dhcpFacts.default_gateway !== null ||
      !dhcpFacts.dhcp_enabled ||
      !dhcpFacts.wifi_connected
    ) {
      return dhcpProcedureError("ipconfig");
    }

    return updateScenarioFacts(dhcpFacts, {
      ip_configuration_inspected: true,
    });
  }

  return wrongScenarioError(
    "IPCONFIG_WRONG_SCENARIO",
    "ipconfig is only valid in scenarios that require IP configuration inspection.",
    "ipconfig"
  );
}

case "OpenItKnowledgeBase": {
  const tcpFacts = getScenarioFacts(state, TCP_SCENARIO_ID);
  if (tcpFacts) {
    if (!isExpectedTcpProcedure(state, "open_it_knowledge_base") || !tcpFacts.application_connection_settings_checked || tcpFacts.knowledge_base_opened) return tcpProcedureError("open_it_knowledge_base");
    return updateScenarioFacts(tcpFacts, { knowledge_base_opened: true });
  }
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedDhcpProcedure(state, "open_it_knowledge_base") ||
    !facts.ip_configuration_inspected ||
    facts.knowledge_base_opened
  ) {
    return dhcpProcedureError("open_it_knowledge_base");
  }

  return updateScenarioFacts(facts, {
    knowledge_base_opened: true,
  });
}

case "OpenKb204": {
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedDhcpProcedure(state, "open_kb_204") ||
    !facts.knowledge_base_opened ||
    facts.kb_204_opened
  ) {
    return dhcpProcedureError("open_kb_204");
  }

  return updateScenarioFacts(facts, {
    kb_204_opened: true,
  });
}

case "PingDefaultGateway": {
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (!facts || !isExpectedDhcpProcedure(state, "ping_default_gateway")) {
    return dhcpProcedureError("ping_default_gateway");
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  if (
    procedureIndex === 6 &&
    facts.kb_204_opened &&
    facts.ip_configuration_inspected &&
    !facts.dhcp_lease_renewed &&
    facts.default_gateway === null &&
    !facts.initial_gateway_ping_failed
  ) {
    return updateScenarioFacts(facts, {
      initial_gateway_ping_failed: true,
    });
  }

  if (
    procedureIndex === 11 &&
    facts.renewed_configuration_inspected &&
    facts.default_gateway === "192.168.1.1" &&
    !facts.renewed_gateway_ping_succeeded
  ) {
    return updateScenarioFacts(facts, {
      renewed_gateway_ping_succeeded: true,
    });
  }

  return dhcpProcedureError("ping_default_gateway");
}

case "PingExternalIp": {
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (!facts || !isExpectedDhcpProcedure(state, "ping_external_ip")) {
    return dhcpProcedureError("ping_external_ip");
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  if (
    procedureIndex === 7 &&
    facts.initial_gateway_ping_failed &&
    !facts.initial_external_ping_failed &&
    !facts.dhcp_lease_renewed &&
    facts.default_gateway === null
  ) {
    return updateScenarioFacts(facts, {
      initial_external_ping_failed: true,
    });
  }

  if (
    procedureIndex === 12 &&
    facts.renewed_gateway_ping_succeeded &&
    !facts.renewed_external_ping_succeeded &&
    facts.default_gateway === "192.168.1.1"
  ) {
    return updateScenarioFacts(facts, {
      renewed_external_ping_succeeded: true,
    });
  }

  return dhcpProcedureError("ping_external_ip");
}

case "IpconfigAll": {
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (!facts || !isExpectedDhcpProcedure(state, "ipconfig_all")) {
    return dhcpProcedureError("ipconfig_all");
  }

  const procedureIndex = getSuccessfulScenarioProcedureCount(
    state.scenario,
    state.runLog
  );

  if (
    procedureIndex === 8 &&
    facts.initial_external_ping_failed &&
    !facts.initial_detailed_configuration_inspected &&
    !facts.dhcp_lease_renewed &&
    facts.ipv4_address === "169.254.23.18" &&
    facts.subnet_mask === "255.255.0.0" &&
    facts.default_gateway === null &&
    facts.dhcp_enabled
  ) {
    return updateScenarioFacts(facts, {
      initial_detailed_configuration_inspected: true,
    });
  }

  if (
    procedureIndex === 10 &&
    facts.dhcp_lease_renewed &&
    !facts.renewed_configuration_inspected &&
    facts.ipv4_address === "192.168.1.100" &&
    facts.subnet_mask === "255.255.255.0" &&
    facts.default_gateway === "192.168.1.1"
  ) {
    return updateScenarioFacts(facts, {
      renewed_configuration_inspected: true,
      dhcp_server: "192.168.1.10",
      dns_server: "192.168.1.10",
    });
  }

  return dhcpProcedureError("ipconfig_all");
}

case "IpconfigRenew": {
  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedDhcpProcedure(state, "ipconfig_renew") ||
    !facts.initial_detailed_configuration_inspected ||
    !facts.initial_gateway_ping_failed ||
    !facts.initial_external_ping_failed ||
    facts.dhcp_lease_renewed ||
    facts.ipv4_address !== "169.254.23.18" ||
    facts.subnet_mask !== "255.255.0.0" ||
    facts.default_gateway !== null ||
    !facts.dhcp_enabled ||
    !facts.wifi_connected ||
    facts.dhcp_server !== null ||
    facts.dns_server !== null
  ) {
    return dhcpProcedureError("ipconfig_renew");
  }

  return updateScenarioFacts(facts, {
    dhcp_lease_renewed: true,
    ipv4_address: "192.168.1.100",
    subnet_mask: "255.255.255.0",
    default_gateway: "192.168.1.1",
  });
}

case "Nslookup": {
  const dnsFacts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (dnsFacts) {
    const procedureIndex = getSuccessfulScenarioProcedureCount(
      state.scenario,
      state.runLog
    );

    if (!isExpectedDnsProcedure(state, "nslookup")) {
      return dnsProcedureError("nslookup");
    }

    if (
      procedureIndex === 4 &&
      dnsFacts.command_prompt_opened &&
      dnsFacts.current_portal_address === "192.168.1.60" &&
      !dnsFacts.configured_dns_lookup_succeeded
    ) {
      return updateScenarioFacts(dnsFacts, {
        configured_dns_lookup_succeeded: true,
      });
    }

    return dnsProcedureError("nslookup");
  }

  const facts = getScenarioFacts(state, DHCP_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedDhcpProcedure(state, "nslookup") ||
    !facts.renewed_external_ping_succeeded ||
    facts.dhcp_server !== "192.168.1.10" ||
    facts.dns_server !== "192.168.1.10" ||
    facts.dns_resolution_succeeded
  ) {
    return dhcpProcedureError("nslookup");
  }

  return updateScenarioFacts(facts, {
    dns_resolution_succeeded: true,
  });
}

case "IpconfigDisplayDns": {
  const facts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (!facts || !isExpectedDnsProcedure(state, "ipconfig_displaydns")) return dnsProcedureError("ipconfig_displaydns");
  const procedureIndex = getSuccessfulScenarioProcedureCount(state.scenario, state.runLog);
  if (procedureIndex === 5 && facts.configured_dns_lookup_succeeded && !facts.initial_dns_cache_inspected) {
    return updateScenarioFacts(facts, { initial_dns_cache_inspected: true });
  }
  if (procedureIndex === 8 && facts.dns_cache_flushed && facts.portal_hostname_ping_succeeded && !facts.updated_dns_cache_inspected) {
    return updateScenarioFacts(facts, { updated_dns_cache_inspected: true });
  }
  return dnsProcedureError("ipconfig_displaydns");
}

case "IpconfigFlushDns": {
  const facts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (!facts || !isExpectedDnsProcedure(state, "ipconfig_flushdns") || !facts.initial_dns_cache_inspected || facts.dns_cache_flushed) return dnsProcedureError("ipconfig_flushdns");
  return updateScenarioFacts(facts, { dns_cache_flushed: true, outdated_cached_address: "" });
}

case "PingPortalHostname": {
  const facts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (!facts || !isExpectedDnsProcedure(state, "ping_portal_hostname") || !facts.dns_cache_flushed || facts.portal_hostname_ping_succeeded) return dnsProcedureError("ping_portal_hostname");
  return updateScenarioFacts(facts, { portal_hostname_ping_succeeded: true, outdated_cached_address: "192.168.1.60" });
}

case "TestWebsiteAccess": {
  const facts = getScenarioFacts(state, DNS_SCENARIO_ID);
  if (
    !facts ||
    !isExpectedDnsProcedure(state, "test_website_access") ||
    !facts.identity_verified ||
    facts.website_access_tested
  ) {
    return dnsProcedureError("test_website_access");
  }

  return updateScenarioFacts(facts, {
    website_access_tested: true,
  });
}

// cannot_connect_wifi

case "CheckWifiStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "cannot_connect_wifi" &&
      facts.kind !==
        "cannot_connect_wifi_corrupted_profile"
    )
  ) {
    return wrongScenarioError(
      "CHECK_WIFI_STATUS_WRONG_SCENARIO",
      "check_wifi_status is only valid in Wi-Fi connection scenarios.",
      "check_wifi_status"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code: "CHECK_WIFI_STATUS_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking Wi-Fi status.",
        failingCommand: "check_wifi_status",
      },
    };
  }

  return updateScenarioFacts(facts, {
    wifi_checked: true,
  });
}

case "EnableWifi": {
  const facts = getScenarioFacts(
    state,
    "cannot_connect_wifi"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_WIFI_WRONG_SCENARIO",
      "enable_wifi is only valid in cannot_connect_wifi scenario.",
      "enable_wifi"
    );
  }

  if (!facts.wifi_checked) {
    return {
      error: {
        code: "ENABLE_WIFI_NOT_CHECKED",
        message:
          "Must check WiFi status before enabling WiFi.",
        failingCommand: "enable_wifi",
      },
    };
  }

  return updateScenarioFacts(facts, {
    wifi_enabled: true,
  });
}

case "TestConnection": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "cannot_connect_wifi" &&
      facts.kind !==
        "cannot_connect_wifi_corrupted_profile"
    )
  ) {
    return wrongScenarioError(
      "TEST_CONNECTION_WRONG_SCENARIO",
      "test_connection is only valid in Wi-Fi connection scenarios.",
      "test_connection"
    );
  }

  if (facts.kind === "cannot_connect_wifi") {
    if (!facts.wifi_enabled) {
      return {
        error: {
          code: "TEST_CONNECTION_WIFI_NOT_ENABLED",
          message:
            "Must enable Wi-Fi before testing the connection.",
          failingCommand: "test_connection",
        },
      };
    }

    return completeScenario(facts, {
      can_connect_wifi: true,
    });
  }

  if (!facts.wifi_checked) {
    return {
      error: {
        code: "TEST_CONNECTION_WIFI_NOT_CHECKED",
        message:
          "Must check Wi-Fi status before testing the connection.",
        failingCommand: "test_connection",
      },
    };
  }

  if (!facts.first_connection_tested) {
    return updateScenarioFacts(facts, {
      first_connection_tested: true,
      can_connect_wifi: false,
    });
  }

  if (!facts.wifi_reconnected) {
    return {
      error: {
        code: "TEST_CONNECTION_WIFI_NOT_RECONNECTED",
        message:
          "Must remove the corrupted profile and reconnect to Wi-Fi before the final connection test.",
        failingCommand: "test_connection",
      },
    };
  }

  return completeScenario(facts, {
    can_connect_wifi: true,
  });
}

case "CheckWifiProfile": {
  const facts = getScenarioFacts(
    state,
    "cannot_connect_wifi_corrupted_profile"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_WIFI_PROFILE_WRONG_SCENARIO",
      "check_wifi_profile is only valid in the corrupted Wi-Fi profile scenario.",
      "check_wifi_profile"
    );
  }

  return updateScenarioFacts(facts, {
    wifi_profile_checked: true,
  });
}

case "RemoveCorruptedWifiProfile": {
  const facts = getScenarioFacts(
    state,
    "cannot_connect_wifi_corrupted_profile"
  );

  if (!facts) {
    return wrongScenarioError(
      "REMOVE_CORRUPTED_WIFI_PROFILE_WRONG_SCENARIO",
      "remove_corrupted_wifi_profile is only valid in the corrupted Wi-Fi profile scenario.",
      "remove_corrupted_wifi_profile"
    );
  }

  return updateScenarioFacts(facts, {
    corrupted_wifi_profile_removed: true,
  });
}

case "ReconnectWifi": {
  const facts = getScenarioFacts(
    state,
    "cannot_connect_wifi_corrupted_profile"
  );

  if (!facts) {
    return wrongScenarioError(
      "RECONNECT_WIFI_WRONG_SCENARIO",
      "reconnect_wifi is only valid in the corrupted Wi-Fi profile scenario.",
      "reconnect_wifi"
    );
  }

  return updateScenarioFacts(facts, {
    wifi_reconnected: true,
  });
}

case "CheckNetworkStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "internet_no_access" &&
      facts.kind !== "internet_no_access_proxy" &&
      facts.kind !== "dns_incorrect_configuration" &&
      facts.kind !== DHCP_SCENARIO_ID &&
      facts.kind !== DNS_SCENARIO_ID &&
      facts.kind !== TCP_SCENARIO_ID
    )
  ) {
    return wrongScenarioError(
      "CHECK_NETWORK_STATUS_WRONG_SCENARIO",
      "check_network_status is only valid in internet access scenarios.",
      "check_network_status"
    );
  }

  if (facts.kind === TCP_SCENARIO_ID) {
    if (
      !isExpectedTcpProcedure(state, "check_network_status") ||
      !facts.identity_verified ||
      !facts.physical_network_connection_checked ||
      facts.network_status_checked
    ) {
      return tcpProcedureError("check_network_status");
    }

    return updateScenarioFacts(facts, {
      network_status_checked: true,
    });
  }

  if (facts.kind === DNS_SCENARIO_ID) {
    if (
      !isExpectedDnsProcedure(state, "check_network_status") ||
      !facts.identity_verified ||
      facts.network_status_checked
    ) {
      return dnsProcedureError("check_network_status");
    }

    return updateScenarioFacts(facts, {
      network_status_checked: true,
    });
  }

  if (facts.kind === DHCP_SCENARIO_ID) {
    if (
      !isExpectedDhcpProcedure(state, "check_network_status") ||
      !facts.identity_verified ||
      facts.network_status_checked
    ) {
      return dhcpProcedureError("check_network_status");
    }

    return updateScenarioFacts(facts, {
      network_status_checked: true,
    });
  }

  if (facts.kind === "dns_incorrect_configuration") {
    return updateScenarioFacts(facts, {
      network_status_checked: true,
    });
  }

  return updateScenarioFacts(facts, {
    network_checked: true,
  });
}

case "CheckDnsConfiguration": {
  const facts = getScenarioFacts(
    state,
    "dns_incorrect_configuration"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DNS_CONFIGURATION_WRONG_SCENARIO",
      "check_dns_configuration is only valid in the DNS configuration scenario.",
      "check_dns_configuration"
    );
  }

  if (!facts.internet_connection_tested) {
    return {
      error: {
        code: "CHECK_DNS_CONFIGURATION_CONNECTION_NOT_TESTED",
        message:
          "Must test internet connectivity before checking DNS configuration.",
        failingCommand: "check_dns_configuration",
      },
    };
  }

  return updateScenarioFacts(facts, {
    dns_configuration_checked: true,
  });
}

case "TestDnsServerConnectivity": {
  const facts = getScenarioFacts(
    state,
    "dns_incorrect_configuration"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_DNS_SERVER_CONNECTIVITY_WRONG_SCENARIO",
      "test_dns_server_connectivity is only valid in the DNS configuration scenario.",
      "test_dns_server_connectivity"
    );
  }

  if (!facts.dns_configuration_checked) {
    return {
      error: {
        code: "TEST_DNS_SERVER_CONNECTIVITY_CONFIGURATION_NOT_CHECKED",
        message:
          "Must check DNS configuration before testing DNS server connectivity.",
        failingCommand: "test_dns_server_connectivity",
      },
    };
  }

  return updateScenarioFacts(facts, {
    dns_server_connectivity_tested: true,
  });
}

case "TestDnsResolution": {
  const facts = getScenarioFacts(
    state,
    "dns_incorrect_configuration"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_DNS_RESOLUTION_WRONG_SCENARIO",
      "test_dns_resolution is only valid in the DNS configuration scenario.",
      "test_dns_resolution"
    );
  }

  if (!facts.dns_server_connectivity_tested) {
    return {
      error: {
        code: "TEST_DNS_RESOLUTION_SERVER_NOT_TESTED",
        message:
          "Must test DNS server connectivity before testing DNS resolution.",
        failingCommand: "test_dns_resolution",
      },
    };
  }

  if (!facts.dns_configuration_corrected) {
    return updateScenarioFacts(facts, {
      dns_resolution_tested: true,
      dns_resolution_restored: false,
    });
  }

  return updateScenarioFacts(facts, {
    dns_resolution_tested: true,
    dns_resolution_restored: true,
  });
}

case "CorrectDnsConfiguration": {
  const facts = getScenarioFacts(
    state,
    "dns_incorrect_configuration"
  );

  if (!facts) {
    return wrongScenarioError(
      "CORRECT_DNS_CONFIGURATION_WRONG_SCENARIO",
      "correct_dns_configuration is only valid in the DNS configuration scenario.",
      "correct_dns_configuration"
    );
  }

  if (!facts.dns_resolution_tested) {
    return {
      error: {
        code: "CORRECT_DNS_CONFIGURATION_RESOLUTION_NOT_TESTED",
        message:
          "Must confirm the DNS resolution failure before correcting DNS configuration.",
        failingCommand: "correct_dns_configuration",
      },
    };
  }

  return updateScenarioFacts(facts, {
    dns_configuration_corrected: true,
  });
}

case "TestInternetConnection": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "internet_no_access" &&
      facts.kind !== "internet_no_access_proxy" &&
      facts.kind !== "slow_network_connection" &&
      facts.kind !== "ethernet_not_connected" &&
      facts.kind !== "dns_incorrect_configuration" &&
      facts.kind !== DHCP_SCENARIO_ID &&
      facts.kind !== DNS_SCENARIO_ID
    )
  ) {
    return wrongScenarioError(
      "TEST_INTERNET_CONNECTION_WRONG_SCENARIO",
      "test_internet_connection is only valid in internet connectivity scenarios.",
      "test_internet_connection"
    );
  }

  if (facts.kind === DHCP_SCENARIO_ID) {
    if (
      !isExpectedDhcpProcedure(state, "test_internet_connection") ||
      !facts.identity_verified ||
      !facts.network_status_checked ||
      !facts.command_prompt_opened ||
      !facts.ip_configuration_inspected ||
      !facts.knowledge_base_opened ||
      !facts.kb_204_opened ||
      !facts.initial_gateway_ping_failed ||
      !facts.initial_external_ping_failed ||
      !facts.initial_detailed_configuration_inspected ||
      !facts.dhcp_lease_renewed ||
      !facts.renewed_configuration_inspected ||
      !facts.renewed_gateway_ping_succeeded ||
      !facts.renewed_external_ping_succeeded ||
      !facts.dns_resolution_succeeded ||
      facts.internet_access_restored ||
      facts.user_confirmed_access ||
      facts.ipv4_address !== "192.168.1.100" ||
      facts.subnet_mask !== "255.255.255.0" ||
      facts.default_gateway !== "192.168.1.1" ||
      facts.dhcp_server !== "192.168.1.10" ||
      facts.dns_server !== "192.168.1.10"
    ) {
      return dhcpProcedureError("test_internet_connection");
    }

    return completeScenario(facts, {
      internet_access_restored: true,
      user_confirmed_access: true,
    });
  }

  if (facts.kind === DNS_SCENARIO_ID) {
    if (
      !isExpectedDnsProcedure(state, "test_internet_connection") ||
      !facts.updated_dns_cache_inspected ||
      !facts.portal_hostname_ping_succeeded ||
      !facts.dns_cache_flushed ||
      facts.internet_access_verified ||
      facts.user_confirmed_resolution
    ) {
      return dnsProcedureError("test_internet_connection");
    }

    return completeScenario(facts, {
      internet_access_verified: true,
      user_confirmed_resolution: true,
    });
  }

  if (facts.kind === "internet_no_access") {
    return completeScenario(facts, {
      internet_restored: true,
    });
  }

  if (facts.kind === "internet_no_access_proxy") {
    if (!facts.first_internet_tested) {
      return updateScenarioFacts(facts, {
        first_internet_tested: true,
        internet_restored: false,
      });
    }

    if (
      !facts.incorrect_proxy_disabled ||
      !facts.network_adapter_restarted
    ) {
      return {
        error: {
          code: "TEST_INTERNET_CONNECTION_PROXY_FIX_INCOMPLETE",
          message:
            "Must disable the incorrect proxy and restart the network adapter before the final internet test.",
          failingCommand: "test_internet_connection",
        },
      };
    }

    return completeScenario(facts, {
      internet_restored: true,
    });
  }

  if (facts.kind === "dns_incorrect_configuration") {
  if (!facts.network_status_checked) {
    return {
      error: {
        code: "TEST_INTERNET_CONNECTION_NETWORK_NOT_CHECKED",
        message:
          "Must check network status before testing internet connectivity.",
        failingCommand: "test_internet_connection",
      },
    };
  }

  if (!facts.internet_connection_tested) {
    return updateScenarioFacts(facts, {
      internet_connection_tested: true,
      internet_access_restored: false,
    });
  }

  if (!facts.dns_resolution_restored) {
    return {
      error: {
        code: "TEST_INTERNET_CONNECTION_DNS_NOT_RESTORED",
        message:
          "DNS resolution must be restored before the final internet connectivity test.",
        failingCommand: "test_internet_connection",
      },
    };
  }

  return completeScenario(facts, {
    internet_access_restored: true,
  });
}

  if (facts.kind === "slow_network_connection") {
    return completeScenario(facts, {
      internet_speed_restored: true,
    });
  }

  return completeScenario(facts, {
    ethernet_connection_restored: true,
  });
}

case "CheckProxySettings": {
  const facts = getScenarioFacts(
    state,
    "internet_no_access_proxy"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_PROXY_SETTINGS_WRONG_SCENARIO",
      "check_proxy_settings is only valid in the proxy internet-access scenario.",
      "check_proxy_settings"
    );
  }

  return updateScenarioFacts(facts, {
    proxy_settings_checked: true,
  });
}

case "DisableIncorrectProxy": {
  const facts = getScenarioFacts(
    state,
    "internet_no_access_proxy"
  );

  if (!facts) {
    return wrongScenarioError(
      "DISABLE_INCORRECT_PROXY_WRONG_SCENARIO",
      "disable_incorrect_proxy is only valid in the proxy internet-access scenario.",
      "disable_incorrect_proxy"
    );
  }

  return updateScenarioFacts(facts, {
    incorrect_proxy_disabled: true,
  });
}

// --- DEVICE / PERFORMANCE PLANS --- //

// too_many_apps_running
case "CheckRunningApps": {
  const facts = getScenarioFacts(
    state,
    "too_many_apps_running"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_RUNNING_APPS_WRONG_SCENARIO",
      "check_running_apps is only valid in too_many_apps_running scenario.",
      "check_running_apps"
    );
  }

  return updateScenarioFacts(facts, {
    apps_checked: true,
  });
}

case "CloseUnnecessaryApps": {
  const facts = getScenarioFacts(
    state,
    "too_many_apps_running"
  );

  if (!facts) {
    return wrongScenarioError(
      "CLOSE_UNNECESSARY_APPS_WRONG_SCENARIO",
      "close_unnecessary_apps is only valid in too_many_apps_running scenario.",
      "close_unnecessary_apps"
    );
  }

  return updateScenarioFacts(facts, {
    apps_closed: true,
  });
}

case "TestPerformance": {
  const facts = state.scenarioFacts;

  if (!facts) {
    return wrongScenarioError(
      "TEST_PERFORMANCE_NO_FACTS",
      "No scenario facts found.",
      "test_performance"
    );
  }

  if (facts.kind === "too_many_apps_running") {
    return completeScenario(facts, {
      performance_ok: true,
    });
  }

  if (facts.kind === "low_memory") {
    return completeScenario(facts, {
      memory_ok: true,
    });
  }

  if (facts.kind === COMPUTER_RUNNING_SLOWLY_SCENARIO_ID) {
    if (facts.identity_verified && !facts.initial_performance_check_completed) {
      return updateScenarioFacts(facts, {
        initial_performance_check_completed: true,
      });
    }

    if (facts.workstation_restarted && !facts.post_restart_performance_check_completed) {
      return updateScenarioFacts(facts, {
        post_restart_performance_check_completed: true,
        symptoms_recurred: true,
      });
    }

    if (
      facts.post_update_resources_verified &&
      facts.memory_growth_not_reproduced &&
      !facts.user_confirmation_received
    ) {
      return completeScenario(facts, {
        final_performance_verified: true,
        user_confirmation_received: true,
      });
    }
  }

  return wrongScenarioError(
    "TEST_PERFORMANCE_WRONG_SCENARIO",
    "test_performance is not valid for this scenario.",
    "test_performance"
  );
}

// low_memory

case "CheckMemoryUsage": {
  const facts = getScenarioFacts(
    state,
    "low_memory"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_MEMORY_USAGE_WRONG_SCENARIO",
      "check_memory_usage is only valid in low_memory scenario.",
      "check_memory_usage"
    );
  }

  return updateScenarioFacts(facts, {
    memory_checked: true,
  });
}

case "CloseMemoryHeavyApps": {
  const facts = getScenarioFacts(
    state,
    "low_memory"
  );

  if (!facts) {
    return wrongScenarioError(
      "CLOSE_MEMORY_HEAVY_APPS_WRONG_SCENARIO",
      "close_memory_heavy_apps is only valid in low_memory scenario.",
      "close_memory_heavy_apps"
    );
  }

  return updateScenarioFacts(facts, {
    memory_heavy_apps_closed: true,
  });
}

case "InspectTaskManager": {
  const facts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (
    !facts ||
    facts.task_manager_inspected ||
    !facts.symptoms_recurred ||
    !facts.disk_space_checked
  ) {
    return wrongScenarioError(
      "INSPECT_TASK_MANAGER_PREREQUISITE_FAILED",
      "Task Manager inspection is not authorized by the current Computer Running Slowly evidence.",
      "inspect_task_manager",
    );
  }
  return updateScenarioFacts(facts, {
    task_manager_inspected: true,
    resource_pressure_observed: true,
  });
}

case "InspectResourceMonitor": {
  const facts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (
    !facts ||
    !facts.task_manager_inspected ||
    !facts.resource_pressure_observed ||
    facts.resource_monitor_inspected
  ) {
    return wrongScenarioError(
      "INSPECT_RESOURCE_MONITOR_PREREQUISITE_FAILED",
      "Resource Monitor inspection requires the preceding Task Manager evidence.",
      "inspect_resource_monitor",
    );
  }
  return updateScenarioFacts(facts, {
    resource_monitor_inspected: true,
    paging_activity_observed: true,
    baseline_memory_growth_observed: true,
  });
}

case "ReviewApplicationSupportInformation": {
  const facts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (
    !facts ||
    !facts.resource_monitor_inspected ||
    !facts.baseline_memory_growth_observed ||
    facts.support_information_reviewed
  ) {
    return wrongScenarioError(
      "REVIEW_APPLICATION_SUPPORT_PREREQUISITE_FAILED",
      "Application support information requires the preceding resource evidence.",
      "review_application_support_information",
    );
  }
  return updateScenarioFacts(facts, {
    support_information_reviewed: true,
    documented_memory_leak_confirmed: true,
    update_authorized: true,
  });
}

case "SafelyCloseApplication": {
  const facts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (
    !facts ||
    !facts.support_information_reviewed ||
    !facts.documented_memory_leak_confirmed ||
    !facts.update_authorized ||
    !facts.sync_tool_running ||
    facts.application_safely_closed
  ) {
    return wrongScenarioError(
      "SAFE_APPLICATION_CLOSE_PREREQUISITE_FAILED",
      "Company Sync Tool cannot be closed until support authorization and operational safety are established.",
      "safely_close_application",
    );
  }
  return updateScenarioFacts(facts, {
    sync_tool_running: false,
    application_safely_closed: true,
  });
}

case "VerifySystemResourceUtilization": {
  const facts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (
    !facts ||
    !facts.updated_application_verified ||
    facts.post_update_resources_verified
  ) {
    return wrongScenarioError(
      "POST_UPDATE_RESOURCE_VERIFICATION_PREREQUISITE_FAILED",
      "System resources cannot be verified until the updated application has been verified.",
      "verify_system_resource_utilization",
    );
  }
  return updateScenarioFacts(facts, {
    post_update_resources_verified: true,
    memory_growth_not_reproduced: true,
  });
}

case "CheckPrinterStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "printer_not_working" &&
      facts.kind !== "printer_wrong_default_printer" &&
      facts.kind !== PRINTER_SCENARIO_ID
    )
  ) {
    return wrongScenarioError(
      "CHECK_PRINTER_STATUS_WRONG_SCENARIO",
      "check_printer_status is only valid in printer scenarios.",
      "check_printer_status"
    );
  }

  if (facts.kind === PRINTER_SCENARIO_ID) {
    if (
      !isExpectedPrinterProcedure(state, "check_printer_status") ||
      !facts.printing_tested ||
      !facts.printer_physical_status_checked ||
      facts.printer_status_checked
    ) {
      return printerProcedureError("check_printer_status");
    }
    return updateScenarioFacts(facts, { printer_status_checked: true, printer_offline: true });
  }

  return updateScenarioFacts(facts, {
    printer_checked: true,
  });
}

case "CheckDefaultPrinter": {
  const facts = getScenarioFacts(
    state,
    "printer_wrong_default_printer"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DEFAULT_PRINTER_WRONG_SCENARIO",
      "check_default_printer is only valid in printer_wrong_default_printer scenario.",
      "check_default_printer"
    );
  }

  return updateScenarioFacts(facts, {
    default_printer_checked: true,
  });
}

case "SetDefaultPrinter": {
  const facts = getScenarioFacts(
    state,
    "printer_wrong_default_printer"
  );

  if (!facts) {
    return wrongScenarioError(
      "SET_DEFAULT_PRINTER_WRONG_SCENARIO",
      "set_default_printer is only valid in printer_wrong_default_printer scenario.",
      "set_default_printer"
    );
  }

  return updateScenarioFacts(facts, {
    correct_default_printer_set: true,
  });
}

case "RestartPrinter": {
  const facts = getScenarioFacts(
    state,
    "printer_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "RESTART_PRINTER_WRONG_SCENARIO",
      "restart_printer is only valid in printer_not_working scenario.",
      "restart_printer"
    );
  }

  return updateScenarioFacts(facts, {
    printer_restarted: true,
  });
}

case "PrintTestPage": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "printer_not_working" &&
      facts.kind !== "printer_wrong_default_printer" &&
      facts.kind !== PRINTER_SCENARIO_ID
    )
  ) {
    return wrongScenarioError(
      "PRINT_TEST_PAGE_WRONG_SCENARIO",
      "print_test_page is only valid in printer scenarios.",
      "print_test_page"
    );
  }

  if (facts.kind === PRINTER_SCENARIO_ID) {
    if (
      !isExpectedPrinterProcedure(state, "print_test_page") ||
      !facts.queued_document_printed ||
      !facts.printer_ping_succeeded ||
      !facts.printer_port_configuration_corrected
    ) {
      return printerProcedureError("print_test_page");
    }
    return updateScenarioFacts(facts, {
      windows_test_page_printed: true,
    });
  }

  return completeScenario(facts, {
    printer_working: true,
  });
}

// --- FILES / STORAGE PLANS --- //

// disk_space_full

case "CheckDiskSpace": {
  const computerSlowFacts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (computerSlowFacts) {
    if (!computerSlowFacts.symptoms_recurred || computerSlowFacts.disk_space_checked) {
      return wrongScenarioError(
        "COMPUTER_SLOW_DISK_CHECK_PREREQUISITE_FAILED",
        "Disk capacity cannot be checked before the performance issue recurs or repeated after completion.",
        "check_disk_space",
      );
    }
    return updateScenarioFacts(computerSlowFacts, { disk_space_checked: true });
  }

  const facts = getScenarioFacts(
    state,
    "disk_space_full"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DISK_SPACE_WRONG_SCENARIO",
      "check_disk_space is only valid in disk_space_full scenario.",
      "check_disk_space"
    );
  }

  return updateScenarioFacts(facts, {
    disk_checked: true,
  });
}

case "ClearTempFiles": {
  const facts = getScenarioFacts(
    state,
    "disk_space_full"
  );

  if (!facts) {
    return wrongScenarioError(
      "CLEAR_TEMP_FILES_WRONG_SCENARIO",
      "clear_temp_files is only valid in disk_space_full scenario.",
      "clear_temp_files"
    );
  }

  return updateScenarioFacts(facts, {
    temp_files_cleared: true,
  });
}

case "ConfirmStorageAvailable": {
  const facts = getScenarioFacts(
    state,
    "disk_space_full"
  );

  if (!facts) {
    return wrongScenarioError(
      "CONFIRM_STORAGE_AVAILABLE_WRONG_SCENARIO",
      "confirm_storage_available is only valid in disk_space_full scenario.",
      "confirm_storage_available"
    );
  }

  return completeScenario(facts, {
    storage_available: true,
  });
}

// network_drive_missing + network_drive_vpn_required_first

case "CheckNetworkDriveMapping": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "network_drive_missing" &&
      facts.kind !== "network_drive_vpn_required_first"
    )
  ) {
    return wrongScenarioError(
      "CHECK_NETWORK_DRIVE_MAPPING_WRONG_SCENARIO",
      "check_network_drive_mapping is only valid in network drive scenarios.",
      "check_network_drive_mapping"
    );
  }

  return updateScenarioFacts(facts, {
    network_drive_mapping_checked: true,
  });
}

case "RemapNetworkDrive": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "network_drive_missing" &&
      facts.kind !== "network_drive_vpn_required_first"
    )
  ) {
    return wrongScenarioError(
      "REMAP_NETWORK_DRIVE_WRONG_SCENARIO",
      "remap_network_drive is only valid in network drive scenarios.",
      "remap_network_drive"
    );
  }

  return updateScenarioFacts(facts, {
    network_drive_remapped: true,
  });
}

case "TestNetworkDriveAccess": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "network_drive_missing" &&
      facts.kind !== "network_drive_vpn_required_first"
    )
  ) {
    return wrongScenarioError(
      "TEST_NETWORK_DRIVE_ACCESS_WRONG_SCENARIO",
      "test_network_drive_access is only valid in network drive scenarios.",
      "test_network_drive_access"
    );
  }

  return completeScenario(facts, {
    network_drive_access_working: true,
  });
}

// mouse_keyboard_not_working

case "CheckDeviceConnection": {
  const facts = getScenarioFacts(
    state,
    "mouse_keyboard_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DEVICE_CONNECTION_WRONG_SCENARIO",
      "check_device_connection is only valid in mouse_keyboard_not_working scenario.",
      "check_device_connection"
    );
  }

  return updateScenarioFacts(facts, {
    device_connection_checked: true,
  });
}

case "ReconnectDevice": {
  const facts = getScenarioFacts(
    state,
    "mouse_keyboard_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "RECONNECT_DEVICE_WRONG_SCENARIO",
      "reconnect_device is only valid in mouse_keyboard_not_working scenario.",
      "reconnect_device"
    );
  }

  return updateScenarioFacts(facts, {
    device_reconnected: true,
  });
}

case "TestInputDevice": {
  const facts = getScenarioFacts(
    state,
    "mouse_keyboard_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_INPUT_DEVICE_WRONG_SCENARIO",
      "test_input_device is only valid in mouse_keyboard_not_working scenario.",
      "test_input_device"
    );
  }

  return completeScenario(facts, {
    input_device_working: true,
  });
}

// --- SOFTWARE / APPLICATIONS PLANS --- //

// software_app_not_opening + application_crash
case "CheckAppStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "software_app_not_opening" &&
      facts.kind !== "email_application_will_not_open" &&
      facts.kind !== "email_client_corrupted_profile" &&
      facts.kind !== "application_crash" &&
      facts.kind !== "software_app_license_not_assigned" &&
      facts.kind !== "browser_running_slow_extension"
    )
  ) {
    return wrongScenarioError(
      "CHECK_APP_STATUS_WRONG_SCENARIO",
      "check_app_status is only valid in software app scenarios.",
      "check_app_status"
    );
  }

  return updateScenarioFacts(facts, {
    app_status_checked: true,
  });
}

case "CheckLicenseAssignment": {
  const facts = getScenarioFacts(
    state,
    "software_app_license_not_assigned"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_LICENSE_ASSIGNMENT_WRONG_SCENARIO",
      "check_license_assignment is only valid in software_app_license_not_assigned scenario.",
      "check_license_assignment"
    );
  }

  return updateScenarioFacts(facts, {
    license_assignment_checked: true,
  });
}

case "AssignSoftwareLicense": {
  const facts = getScenarioFacts(
    state,
    "software_app_license_not_assigned"
  );

  if (!facts) {
    return wrongScenarioError(
      "ASSIGN_SOFTWARE_LICENSE_WRONG_SCENARIO",
      "assign_software_license is only valid in software_app_license_not_assigned scenario.",
      "assign_software_license"
    );
  }

  return updateScenarioFacts(facts, {
    software_license_assigned: true,
  });
}

case "RestartApplication": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "software_app_not_opening" &&
      facts.kind !== "email_application_will_not_open" &&
      facts.kind !== "email_client_corrupted_profile" &&
      facts.kind !== "application_crash" &&
      facts.kind !== "shared_mailbox_automapping_missing"
    )
  ) {
    return wrongScenarioError(
      "RESTART_APPLICATION_WRONG_SCENARIO",
      "restart_application is only valid in software app scenarios.",
      "restart_application"
    );
  }

  return updateScenarioFacts(facts, {
    application_restarted: true,
  });
}

case "CheckEmailClientProfile": {
  const facts = getScenarioFacts(
    state,
    "email_client_corrupted_profile"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_EMAIL_CLIENT_PROFILE_WRONG_SCENARIO",
      "check_email_client_profile is only valid in the corrupted email profile scenario.",
      "check_email_client_profile"
    );
  }

  if (!facts.application_restarted) {
    return {
      error: {
        code: "CHECK_EMAIL_CLIENT_PROFILE_APPLICATION_NOT_RESTARTED",
        message:
          "Must restart and test the application before checking the email client profile.",
        failingCommand: "check_email_client_profile",
      },
    };
  }

  return updateScenarioFacts(facts, {
    email_client_profile_checked: true,
  });
}

case "RepairEmailClientProfile": {
  const facts = getScenarioFacts(
    state,
    "email_client_corrupted_profile"
  );

  if (!facts) {
    return wrongScenarioError(
      "REPAIR_EMAIL_CLIENT_PROFILE_WRONG_SCENARIO",
      "repair_email_client_profile is only valid in the corrupted email profile scenario.",
      "repair_email_client_profile"
    );
  }

  if (!facts.email_client_profile_checked) {
    return {
      error: {
        code: "REPAIR_EMAIL_CLIENT_PROFILE_NOT_CHECKED",
        message:
          "Must check the email client profile before repairing it.",
        failingCommand: "repair_email_client_profile",
      },
    };
  }

  return updateScenarioFacts(facts, {
    email_client_profile_repaired: true,
  });
}

case "TestApplicationLaunch": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "software_app_not_opening" &&
      facts.kind !== "email_application_will_not_open" &&
      facts.kind !== "email_client_corrupted_profile" &&
      facts.kind !== "application_crash" &&
      facts.kind !== "software_update_required" &&
      facts.kind !== "software_app_license_not_assigned"
    )
  ) {
    return wrongScenarioError(
      "TEST_APPLICATION_LAUNCH_WRONG_SCENARIO",
      "test_application_launch is only valid in software app scenarios.",
      "test_application_launch"
    );
  }

if (
  facts.kind === "email_client_corrupted_profile" &&
  !facts.email_client_profile_repaired
) {
  return updateScenarioFacts(facts, {
    application_launch_tested: true,
    application_working: false,
  });
}

  return completeScenario(facts, {
    application_working: true,
  });
}

// software_update_required

case "CheckSoftwareVersion": {
  const computerSlowFacts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (computerSlowFacts) {
    if (
      !computerSlowFacts.software_update_installed ||
      computerSlowFacts.sync_tool_version !== "2.4.2" ||
      computerSlowFacts.updated_application_verified
    ) {
      return wrongScenarioError(
        "COMPUTER_SYNC_VERSION_CHECK_PREREQUISITE_FAILED",
        "The corrected application version cannot be verified before the approved update is installed.",
        "check_software_version",
      );
    }
    return updateScenarioFacts(computerSlowFacts, {
      sync_tool_running: true,
      updated_application_verified: true,
    });
  }

  const facts = getScenarioFacts(
    state,
    "software_update_required"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_SOFTWARE_VERSION_WRONG_SCENARIO",
      "check_software_version is only valid in software_update_required scenario.",
      "check_software_version"
    );
  }

  return updateScenarioFacts(facts, {
    software_version_checked: true,
  });
}

case "InstallSoftwareUpdate": {
  const computerSlowFacts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (computerSlowFacts) {
    if (
      !computerSlowFacts.support_information_reviewed ||
      !computerSlowFacts.update_authorized ||
      !computerSlowFacts.application_safely_closed ||
      computerSlowFacts.sync_tool_running ||
      computerSlowFacts.software_update_installed
    ) {
      return wrongScenarioError(
        "COMPUTER_SYNC_UPDATE_PREREQUISITE_FAILED",
        "The approved update requires documented authorization and safe application closure.",
        "install_software_update",
      );
    }
    return updateScenarioFacts(computerSlowFacts, {
      sync_tool_version: "2.4.2",
      software_update_installed: true,
    });
  }

  const facts = getScenarioFacts(
    state,
    "software_update_required"
  );

  if (!facts) {
    return wrongScenarioError(
      "INSTALL_SOFTWARE_UPDATE_WRONG_SCENARIO",
      "install_software_update is only valid in software_update_required scenario.",
      "install_software_update"
    );
  }

  return updateScenarioFacts(facts, {
    software_update_installed: true,
  });
}

// microphone_not_working
// microphone_wrong_recording_device

case "CheckMicrophoneSettings": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "microphone_not_working" &&
      facts.kind !== "microphone_wrong_recording_device"
    )
  ) {
    return wrongScenarioError(
      "CHECK_MICROPHONE_SETTINGS_WRONG_SCENARIO",
      "check_microphone_settings is only valid in supported microphone scenarios.",
      "check_microphone_settings"
    );
  }

  return updateScenarioFacts(facts, {
    microphone_settings_checked: true,
  });
}

case "EnableMicrophone": {
  const facts = getScenarioFacts(
    state,
    "microphone_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_MICROPHONE_WRONG_SCENARIO",
      "enable_microphone is only valid in microphone_not_working scenario.",
      "enable_microphone"
    );
  }

  return updateScenarioFacts(facts, {
    microphone_enabled: true,
  });
}

case "CheckRecordingDevice": {
  const facts = getScenarioFacts(
    state,
    "microphone_wrong_recording_device"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_RECORDING_DEVICE_WRONG_SCENARIO",
      "check_recording_device is only valid in the wrong-recording-device microphone scenario.",
      "check_recording_device"
    );
  }

  if (!facts.first_microphone_tested) {
    return {
      error: {
        code:
          "CHECK_RECORDING_DEVICE_MICROPHONE_NOT_TESTED",
        message:
          "Must test the microphone and reproduce the failure before checking the recording device.",
        failingCommand: "check_recording_device",
      },
    };
  }

  return updateScenarioFacts(facts, {
    recording_device_checked: true,
  });
}

case "SelectRecordingDevice": {
  const facts = getScenarioFacts(
    state,
    "microphone_wrong_recording_device"
  );

  if (!facts) {
    return wrongScenarioError(
      "SELECT_RECORDING_DEVICE_WRONG_SCENARIO",
      "select_recording_device is only valid in the wrong-recording-device microphone scenario.",
      "select_recording_device"
    );
  }

  if (!facts.recording_device_checked) {
    return {
      error: {
        code:
          "SELECT_RECORDING_DEVICE_NOT_CHECKED",
        message:
          "Must check the current recording device before selecting the intended microphone.",
        failingCommand: "select_recording_device",
      },
    };
  }

  return updateScenarioFacts(facts, {
    correct_recording_device_selected: true,
  });
}

case "TestMicrophone": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "microphone_not_working" &&
      facts.kind !== "microphone_wrong_recording_device"
    )
  ) {
    return wrongScenarioError(
      "TEST_MICROPHONE_WRONG_SCENARIO",
      "test_microphone is only valid in supported microphone scenarios.",
      "test_microphone"
    );
  }

  if (facts.kind === "microphone_not_working") {
    return completeScenario(facts, {
      microphone_working: true,
    });
  }

  if (!facts.first_microphone_tested) {
    return updateScenarioFacts(facts, {
      first_microphone_tested: true,
      microphone_working: false,
    });
  }

  if (!facts.correct_recording_device_selected) {
    return {
      error: {
        code:
          "TEST_MICROPHONE_RECORDING_DEVICE_NOT_CORRECTED",
        message:
          "Must check and select the intended recording device before the final microphone test.",
        failingCommand: "test_microphone",
      },
    };
  }

  return completeScenario(facts, {
    microphone_working: true,
  });
}

case "CheckSharedDrivePermissions": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "shared_drive_access_issue" &&
      facts.kind !== "shared_drive_group_membership_missing"
    )
  ) {
    return wrongScenarioError(
      "CHECK_SHARED_DRIVE_PERMISSIONS_WRONG_SCENARIO",
      "check_shared_drive_permissions is only valid in shared drive access scenarios.",
      "check_shared_drive_permissions"
    );
  }

  return updateScenarioFacts(facts, {
    shared_drive_permissions_checked: true,
  });
}

case "GrantSharedDriveAccess": {
  const facts = getScenarioFacts(
    state,
    "shared_drive_access_issue"
  );

  if (!facts) {
    return wrongScenarioError(
      "GRANT_SHARED_DRIVE_ACCESS_WRONG_SCENARIO",
      "grant_shared_drive_access is only valid in shared_drive_access_issue scenario.",
      "grant_shared_drive_access"
    );
  }

  return updateScenarioFacts(facts, {
    shared_drive_access_granted: true,
  });
}

case "AddUserToGroup": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "shared_drive_group_membership_missing" &&
      facts.kind !==
        "folder_access_required_security_group_missing"
    )
  ) {
    return wrongScenarioError(
      "ADD_USER_TO_GROUP_WRONG_SCENARIO",
      "add_user_to_group is only valid in supported group-membership scenarios.",
      "add_user_to_group"
    );
  }

  return updateScenarioFacts(facts, {
    user_added_to_group: true,
  });
}

case "TestSharedDriveAccess": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "shared_drive_access_issue" &&
      facts.kind !== "shared_drive_group_membership_missing"
    )
  ) {
    return wrongScenarioError(
      "TEST_SHARED_DRIVE_ACCESS_WRONG_SCENARIO",
      "test_shared_drive_access is only valid in shared drive access scenarios.",
      "test_shared_drive_access"
    );
  }

  return completeScenario(facts, {
    shared_drive_access_working: true,
  });
}

case "CheckUserPermissions": {
  const facts = getScenarioFacts(
    state,
    "permissions_denied"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_USER_PERMISSIONS_WRONG_SCENARIO",
      "check_user_permissions is only valid in permissions_denied scenario.",
      "check_user_permissions"
    );
  }

  return updateScenarioFacts(facts, {
    user_permissions_checked: true,
  });
}

case "GrantRequiredPermission": {
  const facts = getScenarioFacts(
    state,
    "permissions_denied"
  );

  if (!facts) {
    return wrongScenarioError(
      "GRANT_REQUIRED_PERMISSION_WRONG_SCENARIO",
      "grant_required_permission is only valid in permissions_denied scenario.",
      "grant_required_permission"
    );
  }

  return updateScenarioFacts(facts, {
    required_permission_granted: true,
  });
}

case "TestPermissionAccess": {
  const facts = getScenarioFacts(
    state,
    "permissions_denied"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_PERMISSION_ACCESS_WRONG_SCENARIO",
      "test_permission_access is only valid in permissions_denied scenario.",
      "test_permission_access"
    );
  }

  return completeScenario(facts, {
    permission_access_working: true,
  });
}

// folder_access_missing

case "CheckFolderPermissions": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "folder_access_missing" &&
      facts.kind !== "folder_access_required_security_group_missing"
    )
  ) {
    return wrongScenarioError(
      "CHECK_FOLDER_PERMISSIONS_WRONG_SCENARIO",
      "check_folder_permissions is only valid in folder access scenarios.",
      "check_folder_permissions"
    );
  }

  return updateScenarioFacts(facts, {
    folder_permissions_checked: true,
  });
}

case "CheckFolderSecurityGroup": {
  const facts = getScenarioFacts(
    state,
    "folder_access_required_security_group_missing"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_FOLDER_SECURITY_GROUP_WRONG_SCENARIO",
      "check_folder_security_group is only valid in the required security group folder-access scenario.",
      "check_folder_security_group"
    );
  }

  return updateScenarioFacts(facts, {
    folder_security_group_checked: true,
  });
}

case "GrantFolderAccess": {
  const facts = getScenarioFacts(
    state,
    "folder_access_missing"
  );

  if (!facts) {
    return wrongScenarioError(
      "GRANT_FOLDER_ACCESS_WRONG_SCENARIO",
      "grant_folder_access is only valid in folder_access_missing scenario.",
      "grant_folder_access"
    );
  }

  return updateScenarioFacts(facts, {
    folder_access_granted: true,
  });
}

case "TestFolderAccess": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "folder_access_missing" &&
      facts.kind !==
        "folder_access_required_security_group_missing"
    )
  ) {
    return wrongScenarioError(
      "TEST_FOLDER_ACCESS_WRONG_SCENARIO",
      "test_folder_access is only valid in folder access scenarios.",
      "test_folder_access"
    );
  }

  if (facts.kind === "folder_access_missing") {
    return completeScenario(facts, {
      folder_access_working: true,
    });
  }

  if (!facts.first_folder_access_tested) {
    return updateScenarioFacts(facts, {
      first_folder_access_tested: true,
      folder_access_working: false,
    });
  }

  if (
    !facts.folder_security_group_checked ||
    !facts.user_added_to_group
  ) {
    return {
      error: {
        code: "TEST_FOLDER_ACCESS_GROUP_FIX_INCOMPLETE",
        message:
          "Must check the required security group and add the user before performing the final folder access test.",
        failingCommand: "test_folder_access",
      },
    };
  }

  return completeScenario(facts, {
    folder_access_working: true,
  });
}

// webcam_not_working

case "CheckWebcamSettings": {
  const facts = getScenarioFacts(
    state,
    "webcam_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_WEBCAM_SETTINGS_WRONG_SCENARIO",
      "check_webcam_settings is only valid in webcam_not_working scenario.",
      "check_webcam_settings"
    );
  }

  return updateScenarioFacts(facts, {
    webcam_settings_checked: true,
  });
}

case "EnableWebcam": {
  const facts = getScenarioFacts(
    state,
    "webcam_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_WEBCAM_WRONG_SCENARIO",
      "enable_webcam is only valid in webcam_not_working scenario.",
      "enable_webcam"
    );
  }

  return updateScenarioFacts(facts, {
    webcam_enabled: true,
  });
}

case "TestWebcam": {
  const facts = getScenarioFacts(
    state,
    "webcam_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_WEBCAM_WRONG_SCENARIO",
      "test_webcam is only valid in webcam_not_working scenario.",
      "test_webcam"
    );
  }

  return completeScenario(facts, {
    webcam_working: true,
  });
}

case "CheckMfaStatus": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "mfa_code_not_working" &&
      facts.kind !== "vpn_mfa_dependency_missing" &&
      facts.kind !==
        "mfa_code_old_phone_still_registered"
    )
  ) {
    return wrongScenarioError(
      "CHECK_MFA_STATUS_WRONG_SCENARIO",
      "check_mfa_status is only valid in MFA scenarios.",
      "check_mfa_status"
    );
  }

  return updateScenarioFacts(facts, {
    mfa_status_checked: true,
  });
}

case "CheckRegisteredMfaDevice": {
  const facts = getScenarioFacts(
    state,
    "mfa_code_old_phone_still_registered"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_REGISTERED_MFA_DEVICE_WRONG_SCENARIO",
      "check_registered_mfa_device is only valid in mfa_code_old_phone_still_registered scenario.",
      "check_registered_mfa_device"
    );
  }

  return updateScenarioFacts(facts, {
    registered_mfa_device_checked: true,
  });
}

case "RemoveOldMfaDevice": {
  const facts = getScenarioFacts(
    state,
    "mfa_code_old_phone_still_registered"
  );

  if (!facts) {
    return wrongScenarioError(
      "REMOVE_OLD_MFA_DEVICE_WRONG_SCENARIO",
      "remove_old_mfa_device is only valid in mfa_code_old_phone_still_registered scenario.",
      "remove_old_mfa_device"
    );
  }

  return updateScenarioFacts(facts, {
    old_mfa_device_removed: true,
  });
}

case "ResetMfaMethod": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "mfa_code_not_working" &&
      facts.kind !== "vpn_mfa_dependency_missing" &&
      facts.kind !==
        "mfa_code_old_phone_still_registered"
    )
  ) {
    return wrongScenarioError(
      "RESET_MFA_METHOD_WRONG_SCENARIO",
      "reset_mfa_method is only valid in MFA scenarios.",
      "reset_mfa_method"
    );
  }

  return updateScenarioFacts(facts, {
    mfa_method_reset: true,
  });
}

case "TestMfaLogin": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "mfa_code_not_working" &&
      facts.kind !==
        "mfa_code_old_phone_still_registered"
    )
  ) {
    return wrongScenarioError(
      "TEST_MFA_LOGIN_WRONG_SCENARIO",
      "test_mfa_login is only valid in MFA login scenarios.",
      "test_mfa_login"
    );
  }

  return completeScenario(facts, {
    mfa_working: true,
  });
}

// browser_running_slow

case "CheckBrowserCache": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "browser_running_slow" &&
      facts.kind !== "browser_running_slow_extension"
    )
  ) {
    return wrongScenarioError(
      "CHECK_BROWSER_CACHE_WRONG_SCENARIO",
      "check_browser_cache is only valid in browser slow scenarios.",
      "check_browser_cache"
    );
  }

  return updateScenarioFacts(facts, {
    browser_cache_checked: true,
  });
}

case "ClearBrowserCache": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "browser_running_slow" &&
      facts.kind !== "browser_running_slow_extension"
    )
  ) {
    return wrongScenarioError(
      "CLEAR_BROWSER_CACHE_WRONG_SCENARIO",
      "clear_browser_cache is only valid in browser slow scenarios.",
      "clear_browser_cache"
    );
  }

  return updateScenarioFacts(facts, {
    browser_cache_cleared: true,
  });
}

case "CheckBrowserExtensions": {
  const facts = getScenarioFacts(
    state,
    "browser_running_slow_extension"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_BROWSER_EXTENSIONS_WRONG_SCENARIO",
      "check_browser_extensions is only valid in the browser extension scenario.",
      "check_browser_extensions"
    );
  }

  return updateScenarioFacts(facts, {
    browser_extensions_checked: true,
  });
}

case "DisableUnnecessaryExtensions": {
  const facts = getScenarioFacts(
    state,
    "browser_running_slow_extension"
  );

  if (!facts) {
    return wrongScenarioError(
      "DISABLE_UNNECESSARY_EXTENSIONS_WRONG_SCENARIO",
      "disable_unnecessary_extensions is only valid in the browser extension scenario.",
      "disable_unnecessary_extensions"
    );
  }

  return updateScenarioFacts(facts, {
    unnecessary_extensions_disabled: true,
  });
}

case "TestBrowserPerformance": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "browser_running_slow" &&
      facts.kind !== "browser_running_slow_extension"
    )
  ) {
    return wrongScenarioError(
      "TEST_BROWSER_PERFORMANCE_WRONG_SCENARIO",
      "test_browser_performance is only valid in browser slow scenarios.",
      "test_browser_performance"
    );
  }

 if (facts.kind === "browser_running_slow_extension") {
  if (!facts.browser_cache_cleared) {
    return {
      error: {
        code:
          "TEST_BROWSER_PERFORMANCE_CACHE_NOT_CLEARED",
        message:
          "Must complete the normal browser cache troubleshooting before testing performance.",
        failingCommand: "test_browser_performance",
      },
    };
  }

  if (!facts.browser_performance_tested_after_cache) {
    return updateScenarioFacts(facts, {
      browser_performance_tested_after_cache: true,
      browser_performance_ok: false,
    });
  }

  if (!facts.unnecessary_extensions_disabled) {
    return {
      error: {
        code:
          "TEST_BROWSER_PERFORMANCE_EXTENSION_NOT_DISABLED",
        message:
          "Must identify and disable the problematic extension before performing the final performance test.",
        failingCommand: "test_browser_performance",
      },
    };
  }
}

  return completeScenario(facts, {
    browser_performance_ok: true,
  });
}

case "CheckInstallPermissions": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "cannot_install_software" &&
      facts.kind !==
        "cannot_install_software_admin_approval_required"
    )
  ) {
    return wrongScenarioError(
      "CHECK_INSTALL_PERMISSIONS_WRONG_SCENARIO",
      "check_install_permissions is only valid in software installation scenarios.",
      "check_install_permissions"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code:
          "CHECK_INSTALL_PERMISSIONS_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking installation permissions.",
        failingCommand: "check_install_permissions",
      },
    };
  }

  if (facts.install_permissions_checked) {
    return {
      error: {
        code: "CHECK_INSTALL_PERMISSIONS_ALREADY_DONE",
        message:
          "Installation permissions have already been checked.",
        failingCommand: "check_install_permissions",
      },
    };
  }

  return updateScenarioFacts(facts, {
    install_permissions_checked: true,
  });
}

case "CheckSoftwareRequestStatus": {
  const facts = getScenarioFacts(
    state,
    "cannot_install_software_admin_approval_required"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_SOFTWARE_REQUEST_STATUS_WRONG_SCENARIO",
      "check_software_request_status is only valid in the admin approval software installation challenge.",
      "check_software_request_status"
    );
  }

  if (!facts.identity_verified) {
    return {
      error: {
        code:
          "CHECK_SOFTWARE_REQUEST_STATUS_IDENTITY_NOT_VERIFIED",
        message:
          "Must verify identity before checking the software request.",
        failingCommand: "check_software_request_status",
      },
    };
  }

  if (!facts.install_permissions_checked) {
    return {
      error: {
        code:
          "CHECK_SOFTWARE_REQUEST_STATUS_PERMISSIONS_NOT_CHECKED",
        message:
          "Must check installation permissions before checking the software request.",
        failingCommand: "check_software_request_status",
      },
    };
  }

  if (facts.software_request_checked) {
    return {
      error: {
        code:
          "CHECK_SOFTWARE_REQUEST_STATUS_ALREADY_DONE",
        message:
          "The software request status has already been checked.",
        failingCommand: "check_software_request_status",
      },
    };
  }

  return updateScenarioFacts(facts, {
    software_request_checked: true,
  });
}

case "ApproveSoftwareRequest": {
  const facts = getScenarioFacts(
    state,
    "cannot_install_software_admin_approval_required"
  );

  if (!facts) {
    return wrongScenarioError(
      "APPROVE_SOFTWARE_REQUEST_WRONG_SCENARIO",
      "approve_software_request is only valid in the admin approval software installation challenge.",
      "approve_software_request"
    );
  }

  if (!facts.software_request_checked) {
    return {
      error: {
        code:
          "APPROVE_SOFTWARE_REQUEST_STATUS_NOT_CHECKED",
        message:
          "Must check the software request status before approving it.",
        failingCommand: "approve_software_request",
      },
    };
  }

  if (facts.software_request_approved) {
    return {
      error: {
        code: "APPROVE_SOFTWARE_REQUEST_ALREADY_DONE",
        message:
          "The software request has already been approved.",
        failingCommand: "approve_software_request",
      },
    };
  }

  return updateScenarioFacts(facts, {
    software_request_approved: true,
  });
}

case "GrantInstallPermissions": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "cannot_install_software" &&
      facts.kind !==
        "cannot_install_software_admin_approval_required"
    )
  ) {
    return wrongScenarioError(
      "GRANT_INSTALL_PERMISSIONS_WRONG_SCENARIO",
      "grant_install_permissions is only valid in software installation scenarios.",
      "grant_install_permissions"
    );
  }

  if (!facts.install_permissions_checked) {
    return {
      error: {
        code: "GRANT_INSTALL_PERMISSIONS_NOT_CHECKED",
        message:
          "Must check installation permissions before granting them.",
        failingCommand: "grant_install_permissions",
      },
    };
  }

  if (
    facts.kind ===
      "cannot_install_software_admin_approval_required" &&
    !facts.software_request_approved
  ) {
    return {
      error: {
        code:
          "GRANT_INSTALL_PERMISSIONS_REQUEST_NOT_APPROVED",
        message:
          "The software request must be approved before installation permissions can be granted.",
        failingCommand: "grant_install_permissions",
      },
    };
  }

  if (facts.install_permissions_granted) {
    return {
      error: {
        code:
          "GRANT_INSTALL_PERMISSIONS_ALREADY_DONE",
        message:
          "Installation permissions have already been granted.",
        failingCommand: "grant_install_permissions",
      },
    };
  }

  return updateScenarioFacts(facts, {
    install_permissions_granted: true,
  });
}

case "TestSoftwareInstall": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "cannot_install_software" &&
      facts.kind !==
        "cannot_install_software_admin_approval_required"
    )
  ) {
    return wrongScenarioError(
      "TEST_SOFTWARE_INSTALL_WRONG_SCENARIO",
      "test_software_install is only valid in software installation scenarios.",
      "test_software_install"
    );
  }

  if (!facts.install_permissions_granted) {
    return {
      error: {
        code:
          "TEST_SOFTWARE_INSTALL_PERMISSIONS_NOT_GRANTED",
        message:
          "Must grant installation permissions before testing the installation.",
        failingCommand: "test_software_install",
      },
    };
  }

  if (facts.software_install_working) {
    return {
      error: {
        code: "TEST_SOFTWARE_INSTALL_ALREADY_DONE",
        message:
          "The software installation has already been tested.",
        failingCommand: "test_software_install",
      },
    };
  }

  return completeScenario(facts, {
    software_install_working: true,
  });
}

// second_monitor_not_detected
// second_monitor_display_disabled

case "CheckDisplayConnection": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "second_monitor_not_detected" &&
      facts.kind !== "second_monitor_display_disabled" &&
      facts.kind !== "second_monitor_display_adapter_code_43"
    )
  ) {
    return wrongScenarioError(
      "CHECK_DISPLAY_CONNECTION_WRONG_SCENARIO",
      "check_display_connection is only valid in supported second-monitor scenarios.",
      "check_display_connection"
    );
  }

  return updateScenarioFacts(facts, {
    display_connection_checked: true,
  });
}

case "CheckDisplaySettings": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "second_monitor_not_detected" &&
      facts.kind !== "second_monitor_display_disabled"
    )
  ) {
    return wrongScenarioError(
      "CHECK_DISPLAY_SETTINGS_WRONG_SCENARIO",
      "check_display_settings is only valid in supported second-monitor scenarios.",
      "check_display_settings"
    );
  }

  if (!facts.display_connection_checked) {
    return {
      error: {
        code:
          "CHECK_DISPLAY_SETTINGS_CONNECTION_NOT_CHECKED",
        message:
          "Must check the physical display connection before reviewing display settings.",
        failingCommand: "check_display_settings",
      },
    };
  }

  return updateScenarioFacts(facts, {
    display_settings_checked: true,
  });
}

case "DetectSecondMonitor": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "second_monitor_not_detected" &&
      facts.kind !== "second_monitor_display_disabled"
    )
  ) {
    return wrongScenarioError(
      "DETECT_SECOND_MONITOR_WRONG_SCENARIO",
      "detect_second_monitor is only valid in supported second-monitor scenarios.",
      "detect_second_monitor"
    );
  }

  if (!facts.display_settings_checked) {
    return {
      error: {
        code:
          "DETECT_SECOND_MONITOR_SETTINGS_NOT_CHECKED",
        message:
          "Must check display settings before detecting the second monitor.",
        failingCommand: "detect_second_monitor",
      },
    };
  }

  return updateScenarioFacts(facts, {
    second_monitor_detected: true,
  });
}

case "CheckDisplayEnabledStatus": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_disabled"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DISPLAY_ENABLED_STATUS_WRONG_SCENARIO",
      "check_display_enabled_status is only valid in the display-disabled second-monitor scenario.",
      "check_display_enabled_status"
    );
  }

  if (!facts.first_dual_display_tested) {
    return {
      error: {
        code:
          "CHECK_DISPLAY_ENABLED_STATUS_DISPLAY_NOT_TESTED",
        message:
          "Must test the detected second monitor before checking whether the display is enabled.",
        failingCommand:
          "check_display_enabled_status",
      },
    };
  }

  return updateScenarioFacts(facts, {
    display_enabled_status_checked: true,
  });
}

case "EnableSecondDisplay": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_disabled"
  );

  if (!facts) {
    return wrongScenarioError(
      "ENABLE_SECOND_DISPLAY_WRONG_SCENARIO",
      "enable_second_display is only valid in the display-disabled second-monitor scenario.",
      "enable_second_display"
    );
  }

  if (!facts.display_enabled_status_checked) {
    return {
      error: {
        code:
          "ENABLE_SECOND_DISPLAY_STATUS_NOT_CHECKED",
        message:
          "Must check the display enabled status before enabling the second display.",
        failingCommand: "enable_second_display",
      },
    };
  }

  return updateScenarioFacts(facts, {
    second_display_enabled: true,
  });
}

case "TestDualDisplay": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "second_monitor_not_detected" &&
      facts.kind !== "second_monitor_display_disabled"
    )
  ) {
    return wrongScenarioError(
      "TEST_DUAL_DISPLAY_WRONG_SCENARIO",
      "test_dual_display is only valid in supported second-monitor scenarios.",
      "test_dual_display"
    );
  }

  if (!facts.second_monitor_detected) {
    return {
      error: {
        code:
          "TEST_DUAL_DISPLAY_MONITOR_NOT_DETECTED",
        message:
          "Must detect the second monitor before testing dual-display functionality.",
        failingCommand: "test_dual_display",
      },
    };
  }

  if (facts.kind === "second_monitor_not_detected") {
    return completeScenario(facts, {
      dual_display_working: true,
    });
  }

  if (!facts.first_dual_display_tested) {
    return updateScenarioFacts(facts, {
      first_dual_display_tested: true,
      dual_display_working: false,
    });
  }

  if (!facts.second_display_enabled) {
    return {
      error: {
        code:
          "TEST_DUAL_DISPLAY_SECOND_DISPLAY_DISABLED",
        message:
          "Must check and enable the second display before the final dual-display test.",
        failingCommand: "test_dual_display",
      },
    };
  }

  return completeScenario(facts, {
    dual_display_working: true,
  });
}

// second_monitor_display_adapter_code_43

case "CheckDisplayConfiguration": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_DISPLAY_CONFIGURATION_WRONG_SCENARIO",
      "check_display_configuration is only valid in the display-adapter Code 43 scenario.",
      "check_display_configuration"
    );
  }

  return updateScenarioFacts(facts, {
    display_configuration_checked: true,
  });
}

case "DetectDisplays": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "DETECT_DISPLAYS_WRONG_SCENARIO",
      "detect_displays is only valid in the display-adapter Code 43 scenario.",
      "detect_displays"
    );
  }

  if (!facts.first_display_detection_attempted) {
    return updateScenarioFacts(facts, {
      first_display_detection_attempted: true,
    });
  }

  return updateScenarioFacts(facts, {
    second_display_detection_attempted: true,
  });
}

case "IsolateDisplayHardware": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "ISOLATE_DISPLAY_HARDWARE_WRONG_SCENARIO",
      "isolate_display_hardware is only valid in the display-adapter Code 43 scenario.",
      "isolate_display_hardware"
    );
  }

  return updateScenarioFacts(facts, {
    display_hardware_isolated: true,
  });
}

case "ResetGraphicsDriver": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "RESET_GRAPHICS_DRIVER_WRONG_SCENARIO",
      "reset_graphics_driver is only valid in the display-adapter Code 43 scenario.",
      "reset_graphics_driver"
    );
  }

  return updateScenarioFacts(facts, {
    graphics_driver_reset: true,
  });
}

case "RestartWorkstation": {
  const computerSlowFacts = getScenarioFacts(state, COMPUTER_RUNNING_SLOWLY_SCENARIO_ID);
  if (computerSlowFacts) {
    if (
      !computerSlowFacts.identity_verified ||
      !computerSlowFacts.initial_performance_check_completed ||
      computerSlowFacts.workstation_restarted
    ) {
      return wrongScenarioError(
        "COMPUTER_SLOW_RESTART_PREREQUISITE_FAILED",
        "The workstation restart is not authorized by the current scenario state.",
        "restart_workstation",
      );
    }
    return updateScenarioFacts(computerSlowFacts, {
      restart_authorized: true,
      workstation_restarted: true,
    });
  }

  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "RESTART_WORKSTATION_WRONG_SCENARIO",
      "restart_workstation is only valid in the display-adapter Code 43 scenario.",
      "restart_workstation"
    );
  }

  return updateScenarioFacts(facts, {
    workstation_restarted: true,
  });
}

case "InspectDisplayAdapter": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "INSPECT_DISPLAY_ADAPTER_WRONG_SCENARIO",
      "inspect_display_adapter is only valid in the display-adapter Code 43 scenario.",
      "inspect_display_adapter"
    );
  }

  return updateScenarioFacts(facts, {
    display_adapter_inspected: true,
  });
}

case "InspectDeviceStatus": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "INSPECT_DEVICE_STATUS_WRONG_SCENARIO",
      "inspect_device_status is only valid in the display-adapter Code 43 scenario.",
      "inspect_device_status"
    );
  }

  if (!facts.first_device_status_inspected) {
    return updateScenarioFacts(facts, {
      first_device_status_inspected: true,
      code_43_detected: true,
    });
  }

  if (!facts.second_device_status_inspected) {
    return updateScenarioFacts(facts, {
      second_device_status_inspected: true,
      code_43_detected: true,
    });
  }

  return updateScenarioFacts(facts, {
    final_device_status_inspected: true,
    code_43_detected: true,
  });
}

case "UpdateDisplayDriver": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "UPDATE_DISPLAY_DRIVER_WRONG_SCENARIO",
      "update_display_driver is only valid in the display-adapter Code 43 scenario.",
      "update_display_driver"
    );
  }

  return updateScenarioFacts(facts, {
    display_driver_updated: true,
  });
}

case "ReinstallDisplayDriver": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "REINSTALL_DISPLAY_DRIVER_WRONG_SCENARIO",
      "reinstall_display_driver is only valid in the display-adapter Code 43 scenario.",
      "reinstall_display_driver"
    );
  }

  return updateScenarioFacts(facts, {
    display_driver_reinstalled: true,
  });
}

case "EscalateDisplayIssue": {
  const facts = getScenarioFacts(
    state,
    "second_monitor_display_adapter_code_43"
  );

  if (!facts) {
    return wrongScenarioError(
      "ESCALATE_DISPLAY_ISSUE_WRONG_SCENARIO",
      "escalate_display_issue is only valid in the display-adapter Code 43 scenario.",
      "escalate_display_issue"
    );
  }

  return completeScenario(facts, {
    display_issue_escalated: true,
  });
}

case "CheckAudioOutput": {
  const facts = getScenarioFacts(
    state,
    "audio_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_AUDIO_OUTPUT_WRONG_SCENARIO",
      "check_audio_output is only valid in audio_not_working scenario.",
      "check_audio_output"
    );
  }

  return updateScenarioFacts(facts, {
    audio_output_checked: true,
  });
}

case "CheckVolumeStatus": {
  const facts = getScenarioFacts(
    state,
    "audio_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_VOLUME_STATUS_WRONG_SCENARIO",
      "check_volume_status is only valid in audio_not_working scenario.",
      "check_volume_status"
    );
  }

  return updateScenarioFacts(facts, {
    volume_status_checked: true,
  });
}

case "SelectAudioOutput": {
  const facts = getScenarioFacts(
    state,
    "audio_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "SELECT_AUDIO_OUTPUT_WRONG_SCENARIO",
      "select_audio_output is only valid in audio_not_working scenario.",
      "select_audio_output"
    );
  }

  return updateScenarioFacts(facts, {
    audio_output_selected: true,
  });
}

case "TestAudio": {
  const facts = getScenarioFacts(
    state,
    "audio_not_working"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_AUDIO_WRONG_SCENARIO",
      "test_audio is only valid in audio_not_working scenario.",
      "test_audio"
    );
  }

  return completeScenario(facts, {
    audio_working: true,
  });
}

// ethernet_not_connected

case "CheckEthernetConnection": {
  const facts = getScenarioFacts(
    state,
    "ethernet_not_connected"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_ETHERNET_CONNECTION_WRONG_SCENARIO",
      "check_ethernet_connection is only valid in ethernet_not_connected scenario.",
      "check_ethernet_connection"
    );
  }

  return updateScenarioFacts(facts, {
    ethernet_checked: true,
  });
}

case "ReconnectEthernetCable": {
  const facts = getScenarioFacts(
    state,
    "ethernet_not_connected"
  );

  if (!facts) {
    return wrongScenarioError(
      "RECONNECT_ETHERNET_CABLE_WRONG_SCENARIO",
      "reconnect_ethernet_cable is only valid in ethernet_not_connected scenario.",
      "reconnect_ethernet_cable"
    );
  }

  return updateScenarioFacts(facts, {
    ethernet_cable_reconnected: true,
  });
}

// slow_network_connection

case "CheckNetworkSpeed": {
  const facts = getScenarioFacts(
    state,
    "slow_network_connection"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_NETWORK_SPEED_WRONG_SCENARIO",
      "check_network_speed is only valid in slow_network_connection scenario.",
      "check_network_speed"
    );
  }

  return updateScenarioFacts(facts, {
    network_speed_checked: true,
  });
}

// internet_no_access

case "CheckNetworkAdapter": {
  const facts = state.scenarioFacts;

  if (!facts) {
    return wrongScenarioError(
      "CHECK_NETWORK_ADAPTER_NO_FACTS",
      "No scenario facts found.",
      "check_network_adapter"
    );
  }

  if (
    facts.kind === "internet_no_access" ||
    facts.kind === "slow_network_connection"
  ) {
    return updateScenarioFacts(facts, {
      network_adapter_checked: true,
    });
  }

  return wrongScenarioError(
    "CHECK_NETWORK_ADAPTER_WRONG_SCENARIO",
    "check_network_adapter is not valid for this scenario.",
    "check_network_adapter"
  );
}

case "RestartNetworkAdapter": {
  const facts = state.scenarioFacts;

  if (
    !facts ||
    (
      facts.kind !== "internet_no_access" &&
      facts.kind !== "internet_no_access_proxy" &&
      facts.kind !== "slow_network_connection"
    )
  ) {
    return wrongScenarioError(
      "RESTART_NETWORK_ADAPTER_WRONG_SCENARIO",
      "restart_network_adapter is only valid in network connectivity scenarios.",
      "restart_network_adapter"
    );
  }

  return updateScenarioFacts(facts, {
    network_adapter_restarted: true,
  });
}

// cannot_open_file

case "CheckFileOpenError": {
  const facts = getScenarioFacts(
    state,
    "cannot_open_file"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_FILE_OPEN_ERROR_WRONG_SCENARIO",
      "check_file_open_error is only valid in cannot_open_file scenario.",
      "check_file_open_error"
    );
  }

  return updateScenarioFacts(facts, {
    file_open_error_checked: true,
  });
}

case "CheckFileAssociation": {
  const facts = getScenarioFacts(
    state,
    "cannot_open_file"
  );

  if (!facts) {
    return wrongScenarioError(
      "CHECK_FILE_ASSOCIATION_WRONG_SCENARIO",
      "check_file_association is only valid in cannot_open_file scenario.",
      "check_file_association"
    );
  }

  return updateScenarioFacts(facts, {
    file_association_checked: true,
  });
}

case "RepairFileAssociation": {
  const facts = getScenarioFacts(
    state,
    "cannot_open_file"
  );

  if (!facts) {
    return wrongScenarioError(
      "REPAIR_FILE_ASSOCIATION_WRONG_SCENARIO",
      "repair_file_association is only valid in cannot_open_file scenario.",
      "repair_file_association"
    );
  }

  return updateScenarioFacts(facts, {
    file_association_repaired: true,
  });
}

case "TestFileOpen": {
  const facts = getScenarioFacts(
    state,
    "cannot_open_file"
  );

  if (!facts) {
    return wrongScenarioError(
      "TEST_FILE_OPEN_WRONG_SCENARIO",
      "test_file_open is only valid in cannot_open_file scenario.",
      "test_file_open"
    );
  }

  return completeScenario(facts, {
    file_opens_successfully: true,
  });
}

case "ReviewFailedAuthenticationAttempts": {
  const facts = getScenarioFacts(
    state,
    "account_lockout_saved_credentials"
  );

  if (!facts) {
    return wrongScenarioError(
      "REVIEW_FAILED_AUTHENTICATION_ATTEMPTS_WRONG_SCENARIO",
      "review_failed_authentication_attempts is only valid in account_lockout_saved_credentials scenario.",
      "review_failed_authentication_attempts"
    );
  }

  return updateScenarioFacts(facts, {
    repeated_authentication_attempts_reviewed: true,
  });
}

// --- SYSTEM / CONTROL PLANS --- //

    case "QuitAttemptToLobby": {
      return {
        executionState: "LOBBY",
        scenario: null,     
        scenarioFacts: null,
        attempt: null,
        error: null,
        result: null,
      };
    }

    case "ViewScorecard": {
      return {
        executionState: "COMPLETED",
        error: null,
      };
    }

    case "ReadOnly": {
      // Enforce single responsibility: ReadOnly is handled in the engine (output-only),
      // so it must never reach the executor.
      return {
        error: {
          code: "READONLY_REACHED_EXECUTOR",
          message: "Invariant violation: ReadOnly plan reached executor.",
          failingCommand: "help/status",
        },
      };
    }
  }

  return assertNever(plan);
}
// Trip wire: executePlan must remain exhaustive.
//
// The assertNever(plan) at the end of executePlan guarantees that every
// ExecutionPlan kind is handled by a switch case. If a new ExecutionPlan
// is added without an execute handler, TypeScript fails before this module
// can compile.
export const EXECUTE_HANDLER_COVERAGE: true = true;