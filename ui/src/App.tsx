import { useEffect, useRef, useState } from "react";
import ProcedureResult from "./components/ProcedureResult";
import "./components/ProcedureResult.css";
import { useResponsive } from "./useResponsive";
import { handleInput } from "./core/engine";
import { evaluateRun } from "./core/score";
import {
  initialState,
  newInvestigationTicket,
} from "./core/state";
import type { SimState } from "./core/types";
import type { ProcedureResultPresentation } from "./core/procedurePresentation";
import type { AppView } from "./appTypes";
import ProfilePage from "./ProfilePage";
import CreateProfilePage from "./CreateProfilePage";
import HistoryPage from "./HistoryPage";
import AttemptDetailPage from "./AttemptDetailPage";
import PlaylistsPage from "./PlaylistsPage";
import PlaylistEditorPage from "./PlaylistEditorPage";
import PlaylistChooser from "./PlaylistChooser";
import PlaylistRunSummaryPage from "./PlaylistRunSummaryPage";
import PlaylistRunDetailPage from "./PlaylistRunDetailPage";
import { createScenarioAttemptRecord } from "./history/createScenarioAttemptRecord";
import {
  appendAttemptRecord,
  loadAttemptHistoryForProfile,
} from "./history/historyStore";
import {
  COLORS,
  TEXT,
  SPACE,
  RADIUS,
  CARD,
  BUTTON,
} from "./uiSystem";
import { isValidScenarioId } from "./core/scenarios";
import { getScenarioLabel } from "./core/scenarioRegistry";
import {
  scenarioTree,
  getPreviewStepLabel,
  getScenarioTypeDisplayLabel,
} from "./core/scenarioTree";
import { COMMAND_ALIASES, parseCommand } from "./core/parse";
import { getProcedureCommandAliases } from "./core/commandRegistry";
import {
  getScenarioProcedureCommands,
  getSuccessfulScenarioProcedureCount,
} from "./core/scenarioRegistry";
import type { UserProfile } from "./profile/types";
import {
  loadActiveProfile,
  saveActiveProfile,
  clearActiveProfile,
} from "./profile/profileStore";

import {
  calculateProfileMetrics,
} from "./profile/calculateProfileMetrics";

import type {
  ScenarioAttemptRecord,
} from "./history/types";

import type {
  SavedPlaylist,
  PlaylistRun,
} from "./playlists/types";

import {
  appendSavedPlaylist,
  replaceSavedPlaylist,
  loadSavedPlaylistsForProfile,
  addScenarioToSavedPlaylist,
  removeScenarioFromSavedPlaylist,
  moveScenarioInSavedPlaylist,
  loadPlaylistRunsForProfile,
  appendPlaylistRun,
  replacePlaylistRun,
} from "./playlists/playlistStore";

import {
  createSavedPlaylist,
  updateSavedPlaylist,
  createPlaylistRun,
} from "./playlists/createPlaylistRecords";

import {
  abandonPlaylistRunRecord,
  advancePlaylistRunRecord,
  attachAttemptToPlaylistRun,
} from "./playlists/playlistRunLifecycle";

import {
  runInvestigationValidation,
  runScenarioValidation,
  type InvestigationValidationReport,
  type ScenarioValidationReport,
} from "./core/scenarioValidation";

import {
  trackAttemptCompletion,
  trackAttemptStart,
  trackAttemptQuit,
  trackAttemptRetry,
  trackProfileCreated,
  trackPlaylistCreated,
  trackPlaylistRunStarted,
  trackPlaylistScenarioIncluded,
} from "./analytics/trainingEvents";

const INVESTIGATION_SCENARIO_LABELS = new Set<string>([
  "Second Monitor — Display Adapter Code 43",
  "Email Client Won't Open — Corrupted Profile",
  "Classic Outlook — Working Offline",
  "Computer Running Slowly",
]);

const CURRENT_STANDARD_SCENARIO_IDS: ReadonlySet<string> = new Set([
  "dhcp_apipa_troubleshooting",
  "dns_lookup_website_not_opening",
  "active_directory_locked_employee_account",
  "network_printer_not_printing",
  "tcp_port_connectivity",
  "active_network_connections_application_port_conflict",
  "computer_running_slowly_memory_leak",
]);

function pickRandomInvestigationScenario() {
  const eligibleScenarios = scenarioTree
    .flatMap((scenarioType) => scenarioType.branches)
    .flatMap((branch) => branch.scenarios)
    .filter(
      (scenario) =>
        (
          INVESTIGATION_SCENARIO_LABELS.has(scenario.label) ||
          CURRENT_STANDARD_SCENARIO_IDS.has(scenario.id)
        ) && Boolean(scenario.selectCommand)
    );

  if (eligibleScenarios.length === 0) {
    return undefined;
  }

  const randomIndex = Math.floor(
    Math.random() * eligibleScenarios.length
  );

  return eligibleScenarios[randomIndex];
}

const LAYOUT = {
  completedHero: "1fr 340px",
  completedSummaryCards: "1fr 1fr 1fr",
  runningMain: "1fr 320px",
};

type ConversationProcedureResult = {
  kind: "procedure-result";
  presentation: ProcedureResultPresentation;
  modeAtExecution: SimState["mode"];
};

type ConversationLogItem = string | ConversationProcedureResult;

function renderConversationItem(
  item: ConversationLogItem,
  index: number,
  currentMode: SimState["mode"],
  annotationsVisible: boolean,
  onAnnotationsVisibilityChange: (visible: boolean) => void
) {
if (typeof item === "string") {
  if (item === "") {
    return <div key={index} style={{ height: "10px" }} />;
  }

  return (
  <div
    key={index}
    className={
      item.startsWith("Last completed procedure:")
        ? "conversation-procedure-divider"
        : undefined
    }
    style={{ marginBottom: "4px" }}
  >
    {item.split("\n").map((line, lineIndex) => {
      const participant = line.match(
        /^(Customer:|Agent:|System:)/
      )?.[0];

      const participantColor =
        participant === "Customer:" ? COLORS.primary :
        participant === "Agent:" ? COLORS.assessment :
        participant === "System:" ? COLORS.success :
        COLORS.body;

      return (
        <span key={lineIndex}>
          {lineIndex > 0 && "\n"}

          {participant ? (
            <>
              <span style={{
                color: participantColor,
                fontWeight: 700,
              }}>
                {participant}
              </span>
              {line.slice(participant.length)}
            </>
          ) : line}
        </span>
      );
    })}
  </div>
);
}

  const { presentation } = item;

  return (
    <div
  key={index}
  className="conversation-procedure-divider"
  style={{ marginBottom: SPACE.md, minWidth: 0 }}
>
      <ProcedureResult
        title={`Last completed procedure:\n${getPreviewStepLabel(presentation.command)}`}
        technicianEntry={presentation.technicianEntry}
        systemResult={presentation.systemResult}
        technicalOutput={presentation.technicalOutput}
        technicalLines={presentation.technicalLines}
        annotations={presentation.annotations}
        learnMore={presentation.learnMore}
        annotationsVisible={annotationsVisible}
        onAnnotationsVisibilityChange={onAnnotationsVisibilityChange}
        showEducationalContainers={
          item.modeAtExecution === "practice" && currentMode === "practice"
        }
      />
    </div>
  );
}

function getVisibleCommands(state: SimState): string[] {
  if (state.executionState === "LOBBY") {
    if (state.scenario === null && state.previewScenario === null) {
      return ["select scenario", "status", "help"];
    }

    return ["start", "status", "help"];
  }

  if (state.executionState === "RUNNING") {
    return ["status", "restart", "quit"];
  }

  if (state.executionState === "COMPLETED") {
    return ["status", "restart", "quit"];
  }

  return [];
}

function formatProcedureInput(input: string): string {
  if (input === "ctrl+shift+esc") {
    return "Ctrl+Shift+Esc";
  }

  if (input.startsWith("win+r ")) {
    return `Win+R ${input.slice("win+r ".length)}`;
  }

  return input
    .replace(/^get-psdrive/i, "Get-PSDrive")
    .replace(/-psprovider/i, "-PSProvider")
    .replace(/\bfilesystem$/i, "FileSystem")
    .replace(/^test-netconnection/i, "Test-NetConnection");
}

function getProcedureInputAliases(command: string): string[] {
  const humanCanonical = command.replaceAll("_", " ");
  const candidates = [
    command,
    humanCanonical,
    ...Object.entries(COMMAND_ALIASES)
      .filter(([, target]) => target === command)
      .map(([alias]) => alias),
    ...getProcedureCommandAliases(command).flatMap((alias) => [
      alias.replaceAll("_", " "),
      alias,
    ]),
  ];

  const uniqueCandidates = [...new Set(candidates)].filter((input) => {
    if (input === command && humanCanonical !== command) {
      return false;
    }

    if (
      input.includes("_") &&
      parseCommand(input.replaceAll("_", " ")).kind === command
    ) {
      return false;
    }

    if (
      /^(?:win|windows)\s*\+\s*r\s/.test(input) &&
      !input.startsWith("win+r ")
    ) {
      return false;
    }

    if (
      input.startsWith("win+r ") &&
      input.endsWith(".exe") &&
      candidates.includes(
        `win+r ${input.slice("win+r ".length, -".exe".length)}`
      )
    ) {
      return false;
    }

    const compactShortcut = input.replace(/\s/g, "");

    if (
      /^(?:ctrl|control)\+shift\+(?:esc|escape)$/.test(
        compactShortcut
      ) &&
      input !== "ctrl+shift+esc"
    ) {
      return false;
    }

    return parseCommand(input).kind === command;
  });

  const priority = (input: string): number => {
    if (input === "ctrl+shift+esc") return 0;
    if (input.startsWith("win+r ")) return 1;

    if (
      /^(?:cmd(?:\.exe)?|powershell(?:\.exe)?|dsa\.msc|taskmgr(?:\.exe)?|resmon(?:\.exe)?|ms-settings:|get-psdrive|explorer\.exe|shutdown\s|ipconfig(?:\s|$)|ping\s+(?:\d|[^\s.]+\.[^\s.]+)|nslookup(?:\s|$)|test-netconnection|netstat|tasklist)/.test(
        input
      )
    ) {
      return 2;
    }

    if (input.startsWith("open ")) return 3;
    if (input === humanCanonical) return 4;
    return 5;
  };

  return [...new Set(uniqueCandidates.map(formatProcedureInput))]
    .filter((input) => parseCommand(input).kind === command)
    .sort((left, right) => priority(left.toLowerCase()) - priority(right.toLowerCase()));
}

function buildLogBlock(message: string): string[] {
  const normalizedMessage = (message || "").replace(/\n{3,}/g, "\n\n").trim();

  return [normalizedMessage, ""];
}

function buildScenarioPreview(
  scenario: {
    label: string;
    skillFocus: string[];
    scenarioContext: string;
    successOutcome: string;
    previewSteps: string[];
  },
  mode: SimState["mode"]
): string {
  if (mode === "investigation") {
    return "Incoming ticket ready.\n\nNext step: type 'start' to begin.";
  }

  return [
    `Scenario selected: ${scenario.label} — Standard`,
    "",
    "Skill Focus:",
    ...scenario.skillFocus.map((skill) => `- ${skill}`),
    "",
    "Scenario Context:",
    scenario.scenarioContext,
    "",
    ...(mode === "practice"
      ? [
          "Expected procedure:",
          ...scenario.previewSteps.map(
            (step) => `- ${getPreviewStepLabel(step)}`
          ),
          "",
        ]
      : []),
    "Success Outcome:",
    scenario.successOutcome,
    "",
    "Next step: type 'start' to begin.",
  ].join("\n");
}

function getCurrentExpectedProcedureLabel(
  state: SimState,
): string | null {
  if (!state.scenario) {
    return null;
  }

  const procedureCommands = getScenarioProcedureCommands(state.scenario);


  const completedProcedureCount =
    state.scenario === "dhcp_apipa_troubleshooting"
      ? getSuccessfulScenarioProcedureCount(
          state.scenario,
          state.runLog
        )
      : state.runLog.filter(
          (event) =>
            event.decision === "ALLOW" &&
            event.plan !== "StartNewAttempt" &&
            event.plan !== "ReadOnly"
        ).length;


  const expectedCommand = procedureCommands[completedProcedureCount];

  return expectedCommand ? getPreviewStepLabel(expectedCommand) : null;
}

function getReportMeasurements(state: SimState) {
  const completedProcedures = state.runLog.filter(
    (event) =>
      event.decision === "ALLOW" &&
      event.plan !== "StartNewAttempt" &&
      event.plan !== "ReadOnly"
  );

  const mistakes = state.runLog.filter((event) => event.decision === "DENY");

  const score =
  state.result?.totalScore ??
  evaluateRun(
    state.runLog,
    state.scenario
      ? getScenarioProcedureCommands(state.scenario).length
      : 0
  ).totalScore;

  return {
    score,
    completedProcedureCount: completedProcedures.length,
    mistakeCount: mistakes.length,
    assistanceCount: state.procedureHelpUsedDuring.length,
    assessmentIntegrity: state.assessmentIntegrity,
  };
}

function formatRunLogTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getRunLogDisplayCommand(event: SimState["runLog"][number]): string {
  return event.attemptedInput ?? event.command;
}

function getMistakeLabel(event: SimState["runLog"][number]): string {
  if (event.mistakeType === "unknown") {
    return "Unknown Command";
  }

  if (event.mistakeType === "repeated") {
    return "Repeated Procedure Attempt";
  }

  if (event.decision === "DENY") {
    return "Wrong Procedure Order";
  }

  return "Recorded Event";
}

function formatRunLogEvent(event: SimState["runLog"][number]): string {
  return `${formatRunLogTime(event.timestamp)} — ${getRunLogDisplayCommand(
    event
  )}`;
}

function getReportDetails(state: SimState) {
  const deniedAttempts = state.runLog.filter(
    (event) => event.decision === "DENY"
  );

  const unknownCommands = deniedAttempts.filter(
    (event) => event.mistakeType === "unknown"
  );

  return {
    deniedAttempts,
    unknownCommands,
  };
}

export default function App() {
const [state, setState] = useState<SimState>(initialState());
const [appView, setAppView] = useState<AppView>("simulator");
const [selectedAttemptId, setSelectedAttemptId] =
  useState<string | null>(null);

const [
  selectedPlaylistRunId,
  setSelectedPlaylistRunId,
] = useState<string | null>(null);

const [selectedPlaylistId, setSelectedPlaylistId] =
  useState<string | null>(null);

const [activePlaylistRun, setActivePlaylistRun] =
  useState<PlaylistRun | null>(null);

const [activeProfile, setActiveProfile] =
  useState<UserProfile | null>(
    loadActiveProfile()
  );

  const [playlistRuns, setPlaylistRuns] =
  useState<PlaylistRun[]>(() => {
    if (activeProfile === null) {
      return [];
    }

    return loadPlaylistRunsForProfile(
      activeProfile.profileId
    );
  });

const [savedPlaylists, setSavedPlaylists] =
  useState<SavedPlaylist[]>(() => {
    if (activeProfile === null) {
      return [];
    }

    return loadSavedPlaylistsForProfile(
      activeProfile.profileId
    );
  });

const selectedPlaylist =
  selectedPlaylistId === null
    ? null
    : savedPlaylists.find(
        (playlist) =>
          playlist.playlistId === selectedPlaylistId
      ) ?? null;

const [profileHistory, setProfileHistory] =
  useState<ScenarioAttemptRecord[]>(() => {
    if (activeProfile === null) {
      return [];
    }

    return loadAttemptHistoryForProfile(
      activeProfile.profileId
    );
  });

const profileMetrics =
  calculateProfileMetrics(profileHistory);

  const selectedAttempt =
  selectedAttemptId === null
    ? null
    : profileHistory.find(
        (attempt) =>
          attempt.attemptId === selectedAttemptId
      ) ?? null;

      const selectedPlaylistRun =
  selectedPlaylistRunId === null
    ? null
    : playlistRuns.find(
        (run) =>
          run.playlistRunId ===
          selectedPlaylistRunId
      ) ?? null;

const [attemptStartedAt, setAttemptStartedAt] =
  useState<string | null>(null);
const [input, setInput] = useState("");
const [log, setLog] = useState<ConversationLogItem[]>([]);

const [annotationPreference, setAnnotationPreference] =
  useState<{
    attemptId: string | null;
    visible: boolean;
  }>({
    attemptId: null,
    visible: false,
  });

const currentAttemptId = state.attempt?.id ?? null;

const annotationsVisible =
  annotationPreference.attemptId === currentAttemptId &&
  annotationPreference.visible;

function handleAnnotationsVisibilityChange(visible: boolean) {
  setAnnotationPreference({
    attemptId: currentAttemptId,
    visible,
  });
}

const [
  scenarioValidationReport,
  setScenarioValidationReport,
] = useState<
  ScenarioValidationReport |
  InvestigationValidationReport |
  null
>(null);
const [validationReportOriginMode, setValidationReportOriginMode] =
  useState<SimState["mode"] | null>(null);
const [validationReportOriginScenarioId, setValidationReportOriginScenarioId] =
  useState<string | null>(null);

const developerToolsEnabled =
  import.meta.env.VITE_ENABLE_DEVELOPER_TOOLS === "true";
const [showDeveloperTools, setShowDeveloperTools] = useState(false);
const [scenarioValidationRunKey, setScenarioValidationRunKey] = useState(0);

const commandInputRef = useRef<HTMLInputElement>(null);
  const conversationRef = useRef<HTMLDivElement>(null);

const [showSelector, setShowSelector] = useState(false);
const [openScenarioTypeId, setOpenScenarioTypeId] = useState<string | null>(null);
const [openBranchId, setOpenBranchId] = useState<string | null>(null);

const [playlistScenarioId, setPlaylistScenarioId] =
  useState<string | null>(null);

const [playlistAddTargetId, setPlaylistAddTargetId] =
  useState<string | null>(null);

const playlistScenario =
  playlistScenarioId === null
    ? null
    : scenarioTree
        .flatMap((scenarioType) => scenarioType.branches)
        .flatMap((branch) => branch.scenarios)
        .find((scenario) => scenario.id === playlistScenarioId) ?? null;

const [procedureHelpPinned, setProcedureHelpPinned] = useState(false);

const [showMobileProcedureHelp, setShowMobileProcedureHelp] = useState(false);

const [showFeedback, setShowFeedback] = useState(false);
const [feedbackType, setFeedbackType] =
  useState<"suggestion" | "feedback">("suggestion");
const [feedbackMessage, setFeedbackMessage] = useState("");
const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
const [feedbackError, setFeedbackError] = useState("");

const scoringOutput = JSON.stringify(
  {
    executionState: state.executionState,
    scenario: state.scenario,
    mode: state.mode,
    attempt: state.attempt,
    score: getReportMeasurements(state).score,
    mistakes: getReportMeasurements(state).mistakeCount,
    runLog: state.runLog,
  },
  null,
  2
);

  useEffect(() => {
    if (
      state.executionState === "RUNNING" ||
      (
        state.executionState === "LOBBY" &&
        state.previewScenario !== null &&
        !showSelector
      )
    ) {
      commandInputRef.current?.focus();
    }
  }, [
    state.executionState,
    state.scenario,
    state.previewScenario,
    showSelector,
    log.length,
  ]);

    useEffect(() => {
    if (state.executionState !== "RUNNING") {
      return;
    }

    const conversation = conversationRef.current;

    if (!conversation) {
      return;
    }

    conversation.scrollTop = conversation.scrollHeight;
  }, [log.length, state.executionState]);

  const mode = state.mode;

  function persistPlaylistRun(
  run: PlaylistRun
): void {
  const updatedRuns =
    replacePlaylistRun(run);

  if (activeProfile === null) {
    setPlaylistRuns([]);
    return;
  }

  const ownedRuns =
    updatedRuns.filter(
      (item) =>
        item.profileId ===
        activeProfile.profileId
    );

  setPlaylistRuns(ownedRuns);
}

  function startPlaylistRun(
  playlist: SavedPlaylist
): void {
  if (
    activeProfile === null ||
    playlist.profileId !== activeProfile.profileId
  ) {
    return;
  }

  if (playlist.scenarioIds.length === 0) {
    return;
  }

  const playlistScenarios =
    playlist.scenarioIds.map((scenarioId) =>
      scenarioTree
        .flatMap(
          (scenarioType) =>
            scenarioType.branches
        )
        .flatMap(
          (branch) =>
            branch.scenarios
        )
        .find(
          (scenario) =>
            scenario.id === scenarioId
        )
    );

  if (
    playlistScenarios.some(
      (scenario) =>
        scenario === undefined ||
        !scenario.selectCommand
    )
  ) {
    return;
  }

  const playlistRun =
    createPlaylistRun({
      playlist,
      mode,
    });

  const updatedRuns =
  appendPlaylistRun(playlistRun);

  trackPlaylistRunStarted();

const ownedRuns =
  updatedRuns.filter(
    (run) =>
      run.profileId ===
      activeProfile.profileId
  );

setPlaylistRuns(ownedRuns);
setActivePlaylistRun(playlistRun);

  const firstScenario =
    playlistScenarios[0];

  if (
    firstScenario === undefined ||
    !firstScenario.selectCommand
  ) {
    return;
  }

  const cleanState: SimState = {
  ...initialState(),
  mode: playlistRun.mode,
};

const out = handleInput(
  cleanState,
  firstScenario.selectCommand
);

setState(out.state);

setLog(
  buildLogBlock(
    buildScenarioPreview(
      firstScenario,
      playlistRun.mode
    )
  )
);

setAttemptStartedAt(null);
setScenarioValidationReport(null);
setProcedureHelpPinned(false);
setShowMobileProcedureHelp(false);

setShowSelector(false);
setOpenScenarioTypeId(null);
setOpenBranchId(null);

setAppView("simulator");
}

function advancePlaylistRun(
  run: PlaylistRun
): void {
  const advanceResult =
    advancePlaylistRunRecord(
      run,
      new Date().toISOString()
    );

  if (
    advanceResult.kind === "ignored"
  ) {
    return;
  }

  if (
    advanceResult.kind === "completed"
  ) {
    persistPlaylistRun(
      advanceResult.run
    );

    setActivePlaylistRun(
      advanceResult.run
    );

    setAttemptStartedAt(null);
    setAppView(
      "playlist_run_summary"
    );

    return;
  }

  const updatedRun =
    advanceResult.run;

  const nextScenarioId =
    advanceResult.nextScenarioId;

  const nextScenario =
    scenarioTree
      .flatMap(
        (scenarioType) =>
          scenarioType.branches
      )
      .flatMap(
        (branch) =>
          branch.scenarios
      )
      .find(
        (scenario) =>
          scenario.id ===
          nextScenarioId
      );

  if (
    nextScenario === undefined ||
    !nextScenario.selectCommand
  ) {
    return;
  }

  persistPlaylistRun(updatedRun);
  setActivePlaylistRun(updatedRun);

  const cleanState: SimState = {
    ...initialState(),
    mode: updatedRun.mode,
  };

  const selectedOut = handleInput(
    cleanState,
    nextScenario.selectCommand
  );

  const startedAt =
    new Date().toISOString();

  const startedOut = handleInput(
    selectedOut.state,
    "start"
  );

  setState(startedOut.state);

  setLog(
    buildLogBlock(
      startedOut.message || ""
    )
  );

  if (
    startedOut.decision.kind === "ALLOW" &&
    startedOut.state.attempt !== null
  ) {
    setAttemptStartedAt(startedAt);

    if (startedOut.state.scenario !== null) {
      trackAttemptStart(
        startedOut.state.attempt.id,
        startedOut.state.scenario,
        startedOut.state.mode
      );
    }
  } else {
    setAttemptStartedAt(null);
  }

  setScenarioValidationReport(null);
  setProcedureHelpPinned(false);
  setShowMobileProcedureHelp(false);

  setShowSelector(false);
  setOpenScenarioTypeId(null);
  setOpenBranchId(null);

  setAppView("simulator");
}

function abandonPlaylistRun(
  attemptId?: string
): void {
  if (activePlaylistRun === null) {
    return;
  }

  const abandonedRun =
    abandonPlaylistRunRecord(
      activePlaylistRun,
      new Date().toISOString(),
      attemptId
    );

  if (
    abandonedRun === activePlaylistRun
  ) {
    return;
  }

  persistPlaylistRun(abandonedRun);
  setActivePlaylistRun(null);
}

  const activeScenarioId =
    state.scenario && isValidScenarioId(state.scenario)
      ? state.scenario
      : null;

  const visibleCommands = getVisibleCommands(state);


  const scenarioProcedureCommands = getScenarioProcedureCommands(state.scenario);
  const currentExpectedProcedureLabel = getCurrentExpectedProcedureLabel(state);

  const currentExpectedCommand =
    currentExpectedProcedureLabel
      ? scenarioProcedureCommands.find(
          (command) => getPreviewStepLabel(command) === currentExpectedProcedureLabel
        )
      : null;


  const parserAliasHelp = currentExpectedCommand
    ? [
        {
          command: currentExpectedCommand,
          label: getPreviewStepLabel(currentExpectedCommand),
          aliases: getProcedureInputAliases(currentExpectedCommand),
        },
      ]
    : [];


  const showProcedureHelp =
    (mode === "practice" || mode === "assessment") &&
    !showSelector &&
    !log.includes("Select a scenario to begin") &&
    state.scenario !== null &&
    state.executionState !== "COMPLETED";

  const procedureHelpOpen = procedureHelpPinned;

    const reportMeasurements = getReportMeasurements(state);
  const reportDetails = getReportDetails(state);

  function runCommand(commandOverride?: string) {
  const trimmed = (commandOverride ?? input).trim();
  if (!trimmed) return;

  const out = handleInput(state, trimmed);

const lower = trimmed.toLowerCase();
const isStart = lower === "start";
const isQuit = lower === "quit";
const isRestart = lower === "restart";

const isAcceptedProcedure =
  out.decision.kind === "ALLOW" &&
  out.decision.plan.kind !== "ReadOnly" &&
  out.decision.plan.kind !== "StartNewAttempt" &&
  out.decision.plan.kind !== "SelectScenario" &&
  out.decision.plan.kind !== "QuitAttemptToLobby" &&
  out.decision.plan.kind !== "ViewScorecard";

if (isAcceptedProcedure) {
  setProcedureHelpPinned(false);
  setShowMobileProcedureHelp(false);
}

const commandTime = new Date().toISOString();

let playlistRunToAdvance:
  PlaylistRun | null = null;

if (
  out.state.executionState === "SCORECARD" &&
  attemptStartedAt !== null
) {
  if (
    out.state.attempt !== null &&
    (out.state.result?.completion === "PASS" ||
      out.state.result?.completion === "FAIL")
  ) {
    trackAttemptCompletion(
      out.state.attempt.id,
      out.state.result.completion
    );
  }

  if (activeProfile !== null) {
const attemptRecord = createScenarioAttemptRecord(
  out.state,
  {
    profileId: activeProfile.profileId,
    startedAt: attemptStartedAt,
    endedAt: commandTime,
    endReason:
      out.state.mode === "investigation" &&
      out.state.result?.completion === "FAIL"
        ? "takeover"
        : "completed",
  }
);

    if (attemptRecord !== null) {
  const updatedHistory =
    appendAttemptRecord(attemptRecord);

  const ownedHistory =
    updatedHistory.filter(
      (attempt) =>
        attempt.profileId ===
        activeProfile.profileId
    );

  setProfileHistory(ownedHistory);

  if (
  activePlaylistRun !== null &&
  activePlaylistRun.status === "running"
) {
  const updatedPlaylistRun =
  attachAttemptToPlaylistRun(
    activePlaylistRun,
    attemptRecord.attemptId
  );

  persistPlaylistRun(updatedPlaylistRun);
setActivePlaylistRun(updatedPlaylistRun);

playlistRunToAdvance =
  updatedPlaylistRun;
}
}
  }

  setAttemptStartedAt(null);
} else if (
  isQuit &&
  out.decision.kind === "ALLOW" &&
  attemptStartedAt !== null
) {
  if (state.attempt !== null) {
    trackAttemptQuit(state.attempt.id);
  }

  if (activeProfile !== null) {
    const attemptRecord = createScenarioAttemptRecord(
      state,
      {
        profileId: activeProfile.profileId,
        startedAt: attemptStartedAt,
        endedAt: commandTime,
        endReason: "quit",
      }
    );

    if (attemptRecord !== null) {
  const updatedHistory =
    appendAttemptRecord(attemptRecord);

  const ownedHistory =
    updatedHistory.filter(
      (attempt) =>
        attempt.profileId ===
        activeProfile.profileId
    );

  setProfileHistory(ownedHistory);

  if (
    activePlaylistRun !== null &&
    activePlaylistRun.status === "running"
  ) {
    abandonPlaylistRun(
      attemptRecord.attemptId
    );
  }
}
  }

  setAttemptStartedAt(null);
} else if (
  isRestart &&
  out.decision.kind === "ALLOW"
) {
  if (
    attemptStartedAt !== null &&
    activeProfile !== null
  ) {
    const attemptRecord = createScenarioAttemptRecord(
      state,
      {
        profileId: activeProfile.profileId,
        startedAt: attemptStartedAt,
        endedAt: commandTime,
        endReason: "restart",
      }
    );

    if (attemptRecord !== null) {
  const updatedHistory =
    appendAttemptRecord(attemptRecord);

  const ownedHistory =
    updatedHistory.filter(
      (attempt) =>
        attempt.profileId ===
        activeProfile.profileId
    );

  setProfileHistory(ownedHistory);

if (
  activePlaylistRun !== null &&
  activePlaylistRun.status === "running"
) {
  const updatedPlaylistRun =
    attachAttemptToPlaylistRun(
      activePlaylistRun,
      attemptRecord.attemptId
    );

  persistPlaylistRun(updatedPlaylistRun);
  setActivePlaylistRun(updatedPlaylistRun);
}
}
  }

  if (state.attempt !== null && attemptStartedAt !== null) {
    trackAttemptRetry(state.attempt.id);
  }

  if (out.state.attempt !== null) {
    setAttemptStartedAt(commandTime);

    if (out.state.scenario !== null) {
      trackAttemptStart(
        out.state.attempt.id,
        out.state.scenario,
        out.state.mode
      );
    }
  } else {
    setAttemptStartedAt(null);
  }
} else if (
  isStart &&
  out.decision.kind === "ALLOW" &&
  out.state.attempt !== null
) {
  setAttemptStartedAt(commandTime);

  if (out.state.scenario !== null) {
    trackAttemptStart(
      out.state.attempt.id,
      out.state.scenario,
      out.state.mode
    );
  }
}

if (playlistRunToAdvance !== null) {
  setInput("");
  advancePlaylistRun(
    playlistRunToAdvance
  );
  return;
}

setState(out.state);

    setLog((prev) => {
      const selectedScenario = scenarioTree
  .flatMap((scenarioType) => scenarioType.branches)
  .flatMap((branch) => branch.scenarios)
  .find((scenario) => scenario.selectCommand === lower);

if (isStart || isQuit || isRestart) {
  setScenarioValidationReport(null);
}

if (selectedScenario && out.decision.kind === "ALLOW") {
  setScenarioValidationReport(null);
  setValidationReportOriginMode(null);
  setValidationReportOriginScenarioId(null);
  return buildLogBlock(buildScenarioPreview(selectedScenario, mode));
}

      if (isStart) {
        return [...buildLogBlock(out.message || "")]; 
      }

if (isQuit) {
  return [];
}

      if (isRestart) {
        return [...buildLogBlock(out.message || "")];
      }

if (out.procedureResult) {
  return [
    ...prev,
    {
      kind: "procedure-result",
      presentation: out.procedureResult,
      modeAtExecution: state.mode,
    },
    "",
  ];
}

const isScorecard = out.state.executionState === "SCORECARD";

if (isScorecard) {

  const completedProcedure =
    mode === "practice" &&
    out.decision.kind === "ALLOW" &&
    out.decision.plan.kind !== "ReadOnly"
      ? `Last completed procedure:\n${getPreviewStepLabel(
          out.decision.plan.kind
            .replace(/([a-z])([A-Z])/g, "$1_$2")
            .toLowerCase()
        )}\n\n`
      : "";

  return [...prev, ...buildLogBlock(completedProcedure + (out.message || ""))];
}

      const recognizedProcedure =
        mode === "practice" &&
        out.decision.kind === "ALLOW" &&
        out.decision.plan.kind !== "ReadOnly"
          ? `Last completed procedure:\n${getPreviewStepLabel(
          out.decision.plan.kind
            .replace(/([a-z])([A-Z])/g, "$1_$2")
            .toLowerCase()
        )}\n\n`
          : "";

      return [...prev, ...buildLogBlock(recognizedProcedure + (out.message || ""))];
    });

    setInput("");
  }

const previewScenarioDetails = scenarioTree
  .flatMap((scenarioType) => scenarioType.branches)
  .flatMap((branch) => branch.scenarios)
  .find(
    (scenario) =>
      scenario.id === state.previewScenario || scenario.id === state.scenario
  );

function runCurrentScenarioValidation() {
  if (!developerToolsEnabled || !previewScenarioDetails) {
    return;
  }

  const scenarioId = previewScenarioDetails.id;
  const selectCommand = previewScenarioDetails.selectCommand;

  if (
    !isValidScenarioId(scenarioId) ||
    !selectCommand
  ) {
    return;
  }

  setScenarioValidationRunKey((current) => current + 1);

  if (state.mode === "investigation") {
    const report = runInvestigationValidation(
      scenarioId,
      selectCommand,
      ""
    );

    setValidationReportOriginMode(state.mode);
    setValidationReportOriginScenarioId(scenarioId);
    setScenarioValidationReport(report);
    return;
  }

  const report = runScenarioValidation(
    scenarioId,
    selectCommand
  );

  setValidationReportOriginMode(state.mode);
  setValidationReportOriginScenarioId(scenarioId);
  setScenarioValidationReport(report);
}


const showState3Preview =
  state.executionState === "LOBBY" &&
  !showSelector &&
  previewScenarioDetails !== undefined;

  const { isMobile } = useResponsive();

const STATE3_TEXT = {
  heading: isMobile ? "16px" : "20px",
  body: isMobile ? "12px" : "16px",
  meta: isMobile ? "11px" : "13px",
  lineHeight: isMobile ? 1.35 : 1.6,
};

const STATE3_DIVIDER = {
  borderColor: COLORS.border,
  margin: isMobile ? "16px 0" : "22px 0",
};

const STATE4_TEXT = {
  title: isMobile ? "18px" : TEXT.title,
  section: isMobile ? "16px" : TEXT.section,
  body: isMobile ? "13px" : TEXT.body,
  detail: isMobile ? "12px" : TEXT.detail,
  lineHeight: isMobile ? 1.45 : 1.6,
};

const isActiveSimulatorWorkspace =
  appView === "simulator" &&
  state.executionState === "RUNNING";

  return (
    <div
      className={
        isActiveSimulatorWorkspace
          ? "app-shell app-shell--active-simulator"
          : "app-shell"
      }
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        padding: isMobile ? SPACE.md : `${SPACE.md} ${SPACE.lg} ${SPACE.lg}`,
        fontFamily: "monospace",
        boxSizing: "border-box",
      }}
    >
       <header
      style={{
        position: "relative",
        minHeight: isMobile ? "auto" : "64px",
        display: "flex",
        alignItems: isMobile ? "stretch" : "center",
        justifyContent: "space-between",
        flexDirection: isMobile ? "column" : "row",
        gap: SPACE.sm,
        marginBottom: SPACE.md,
        padding: `${SPACE.sm} ${SPACE.md}`,
        boxSizing: "border-box",
        borderTop: isMobile ? "1px solid #2a2a2a" : "none",
        borderRight: isMobile ? "1px solid #2a2a2a" : "none",
        borderBottom: "1px solid #2a2a2a",
        borderLeft: isMobile ? "1px solid #2a2a2a" : "none",
        borderRadius: isMobile ? "12px" : 0,
        background: "#0b0f14",
        flexWrap: "wrap",
  }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: "44px",
              height: "44px",
              flex: "0 0 auto",
              display: "grid",
              placeItems: "center",
              border: `1px solid ${COLORS.assessmentStrong}`,
              borderRadius: RADIUS.card,
              background: "rgba(96, 165, 250, 0.10)",
              color: COLORS.assessment,
              fontSize: TEXT.detail,
              fontWeight: 700,
              letterSpacing: "1px",
            }}
          >
            MHD
          </div>

          <div>
            <div
              style={{
                color: COLORS.text,
                fontSize: "18px",
                fontWeight: 700,
                lineHeight: 1.1,
              }}
            >
              MyHelpDeskSim
            </div>

            <div
              style={{
                marginTop: SPACE.xs,
                color: COLORS.muted,
                fontSize: TEXT.label,
              }}
            >
              Help Desk & IT Support Simulator
            </div>
          </div>
        </div>

        <nav
  aria-label="Header utilities"
  style={{
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    justifyContent: isMobile ? "flex-start" : "flex-end",
  }}
>
<div
  style={{
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "3px",
  }}
>
  <button
    type="button"
    onClick={() => {
      setFeedbackSubmitted(false);
      setShowFeedback(true);
    }}
    style={{
      ...BUTTON.secondary,
      fontSize: TEXT.label,
      color: COLORS.body,
      borderRadius: RADIUS.pill,
      padding: "7px 10px",
    }}
  >
    Suggestion / Feedback
  </button>

  <span
    style={{
      fontSize: "9px",
      color: COLORS.muted,
      whiteSpace: "nowrap",
      lineHeight: 1.2,
    }}
  >
    V1 · V2 in Development
  </span>
</div>

{state.executionState !== "RUNNING" &&
  ["Profile"].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
            if (item === "Profile") {
              setAppView("profile");
            }
          }}
              style={{
              ...BUTTON.secondary,
              fontSize: TEXT.label,
              color: COLORS.body,
              borderRadius: RADIUS.pill,
              padding: "7px 10px",
            }}
            >
              {item}
            </button>
          ))}
            </nav>
</header>

{showFeedback && (
  <div
    style={{
  position: "fixed",
  inset: 0,
  zIndex: 300,
  display: "grid",
  placeItems: "center",
  padding: isMobile ? "12px" : "20px",
  overflowY: "auto",
  background: "rgba(0, 0, 0, 0.68)",
}}
  >
    <div
      style={{
  ...CARD.base,
  width: "100%",
  maxWidth: "520px",
  maxHeight: isMobile ? "calc(100vh - 24px)" : "none",
  overflowY: isMobile ? "auto" : "visible",
  padding: isMobile ? SPACE.md : SPACE.lg,
}}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: SPACE.md,
          marginBottom: SPACE.md,
        }}
      >
        <h2
          style={{
            margin: 0,
            color: COLORS.text,
            fontSize: TEXT.section,
          }}
        >
          Suggestion / Feedback
        </h2>

        <button
          type="button"
          onClick={() => setShowFeedback(false)}
          style={BUTTON.secondary}
        >
          Close
        </button>
      </div>

      <div
  style={{
    display: "grid",
    gap: SPACE.md,
  }}
>
  <p
    style={{
      margin: 0,
      color: COLORS.body,
      fontSize: TEXT.body,
      lineHeight: 1.6,
    }}
  >
    Have an idea or something we could improve? Let us know.
  </p>

  <label
    style={{
      display: "grid",
      gap: SPACE.xs,
      color: COLORS.body,
      fontSize: TEXT.detail,
    }}
  >
    Type

    <select
  value={feedbackType}
  onChange={(event) =>
    setFeedbackType(
      event.target.value as "suggestion" | "feedback"
    )
  }
  style={{
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  fontSize: isMobile ? "16px" : TEXT.body,
  color: COLORS.text,
  background: COLORS.panelSoft,
  border: `1px solid ${COLORS.border}`,
  borderRadius: RADIUS.button,
}}
>
      <option value="suggestion">
        Suggestion
      </option>
      <option value="feedback">
        Feedback
      </option>
    </select>
  </label>

  <label
    style={{
      display: "grid",
      gap: SPACE.xs,
      color: COLORS.body,
      fontSize: TEXT.detail,
    }}
  >
    Message

    <textarea
  rows={6}
  value={feedbackMessage}
  onChange={(event) =>
    setFeedbackMessage(event.target.value)
  }
  placeholder="Tell us what you think..."
      style={{
        width: "100%",
        boxSizing: "border-box",
        resize: "vertical",
        padding: "10px 12px",
        fontFamily: "inherit",
        fontSize: isMobile ? "16px" : TEXT.body,
        color: COLORS.text,
        background: COLORS.panelSoft,
        border: `1px solid ${COLORS.border}`,
        borderRadius: RADIUS.button,
      }}
    />
  </label>

  {feedbackSubmitted ? (
  <div
    style={{
      padding: SPACE.md,
      textAlign: "center",
      color: COLORS.text,
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.button,
    }}
  >
    Thanks for your feedback.
  </div>
) : (
  <>
    {feedbackError && (
      <div
        style={{
          padding: SPACE.sm,
          color: COLORS.assessmentStrong,
          border: `1px solid ${COLORS.assessmentStrong}`,
          borderRadius: RADIUS.button,
        }}
      >
        {feedbackError}
      </div>
    )}

    <button
      type="button"
      disabled={
        !feedbackMessage.trim() ||
        feedbackSubmitting
      }
      onClick={async () => {
        const message =
          feedbackMessage.trim();

        if (!message || feedbackSubmitting) {
          return;
        }

        setFeedbackSubmitting(true);
        setFeedbackError("");

        try {
  const response = await fetch("/api/feedback", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: feedbackType,
      message,
      scenario: state.scenario,
      mode: state.mode,
    }),
  });

  if (!response.ok) {
    throw new Error("Feedback submission failed");
  }

  setFeedbackSubmitted(true);
  setFeedbackMessage("");
} catch (error) {
  console.error("Feedback submission failed:", error);

  setFeedbackError(
    "Could not submit feedback. Please try again."
  );
} finally {
  setFeedbackSubmitting(false);
}
      }}
      style={{
        ...BUTTON.primary,
        width: "100%",
        opacity:
          feedbackMessage.trim() &&
          !feedbackSubmitting
            ? 1
            : 0.5,
        cursor:
          feedbackMessage.trim() &&
          !feedbackSubmitting
            ? "pointer"
            : "not-allowed",
      }}
    >
      {feedbackSubmitting
        ? "Submitting..."
        : "Submit Feedback"}
    </button>
  </>
)}
</div>
    </div>
  </div>
)}

{appView === "profile" && (
  <ProfilePage
    activeProfile={activeProfile}
    metrics={profileMetrics}
    history={profileHistory}
    playlists={savedPlaylists}
    onCreateProfile={() => setAppView("create_profile")}
    onOpenHistory={() => setAppView("history")}
    onOpenPlaylists={() => setAppView("playlists")}
    onBackToSimulator={() => setAppView("simulator")}
    onSignIn={(profile) => {
  saveActiveProfile(profile);
  setActiveProfile(profile);

  setProfileHistory(
    loadAttemptHistoryForProfile(profile.profileId)
  );

  setSavedPlaylists(
    loadSavedPlaylistsForProfile(profile.profileId)
  );

  setPlaylistRuns(
    loadPlaylistRunsForProfile(profile.profileId)
  );

  setActivePlaylistRun(null);
  setAppView("profile");
}}
    onSignOut={() => {
      clearActiveProfile();

      setActiveProfile(null);
      setProfileHistory([]);
      setSavedPlaylists([]);
      setPlaylistRuns([]);
      setActivePlaylistRun(null);

      setAppView("profile");
    }}
  />
)}

{appView === "playlists" && (
  <PlaylistsPage
    playlists={savedPlaylists}
    onRunPlaylist={(playlistId) => {
      const playlist =
        savedPlaylists.find(
          (item) =>
            item.playlistId === playlistId
        );

      if (!playlist) {
        return;
      }

      startPlaylistRun(playlist);
    }}
    onCreatePlaylist={() => {
  setSelectedPlaylistId(null);
  setPlaylistScenarioId(null);
  setAppView("playlist_editor");
}}
    onOpenPlaylist={(playlistId) => {
      setSelectedPlaylistId(playlistId);
      setAppView("playlist_editor");
    }}
    onBackToProfile={() =>
      setAppView("profile")
    }
  />
)}

{appView === "playlist_editor" && (
  <PlaylistEditorPage
  playlist={selectedPlaylist}
  onRemoveScenario={(scenarioId) => {
  if (
    activeProfile === null ||
    selectedPlaylist === null
  ) {
    return;
  }

  const updatedPlaylists =
    removeScenarioFromSavedPlaylist(
      selectedPlaylist.playlistId,
      scenarioId
    );

  const ownedPlaylists =
    updatedPlaylists.filter(
      (playlist) =>
        playlist.profileId ===
        activeProfile.profileId
    );

  setSavedPlaylists(ownedPlaylists);
}}
    onMoveScenario={(scenarioId, direction) => {
      if (
        activeProfile === null ||
        selectedPlaylist === null
      ) {
        return;
      }

      const updatedPlaylists =
        moveScenarioInSavedPlaylist(
          selectedPlaylist.playlistId,
          scenarioId,
          direction
        );

      const ownedPlaylists =
        updatedPlaylists.filter(
          (playlist) =>
            playlist.profileId ===
            activeProfile.profileId
        );

      setSavedPlaylists(ownedPlaylists);
    }}

    onAddScenario={() => {
  if (selectedPlaylist === null) {
    return;
  }

  const defaultScenarioType =
    scenarioTree.find(
      (scenarioType) =>
        scenarioType.enabled
    );

  setPlaylistAddTargetId(
    selectedPlaylist.playlistId
  );

  setAppView("simulator");
  setShowSelector(true);

  setOpenScenarioTypeId(
    defaultScenarioType?.typeId ?? null
  );

  setOpenBranchId(
    defaultScenarioType?.branches[0]?.tierId ??
      null
  );

  setLog([
    "Choose a scenario to add to the playlist",
  ]);
}}

    onSave={(name) => {
  if (activeProfile === null) {
    return;
  }

  if (selectedPlaylist !== null) {
    const updatedPlaylist =
      updateSavedPlaylist(
        selectedPlaylist,
        {
          name,
          scenarioIds:
            selectedPlaylist.scenarioIds,
        }
      );

    const updatedPlaylists =
      replaceSavedPlaylist(
        updatedPlaylist
      );

    const ownedPlaylists =
      updatedPlaylists.filter(
        (item) =>
          item.profileId ===
          activeProfile.profileId
      );

    setSavedPlaylists(ownedPlaylists);
    setSelectedPlaylistId(null);
    setPlaylistScenarioId(null);
    setAppView("playlists");
    return;
  }

  const playlist =
    createSavedPlaylist({
      profileId:
        activeProfile.profileId,
      name,
      scenarioIds:
        playlistScenarioId === null
          ? []
          : [playlistScenarioId],
    });

  const updatedPlaylists =
    appendSavedPlaylist(playlist);

  trackPlaylistCreated();

  if (
    playlistScenarioId !== null &&
    updatedPlaylists.some(
      (item) =>
        item.playlistId === playlist.playlistId &&
        item.profileId === activeProfile.profileId &&
        item.scenarioIds.includes(playlistScenarioId)
    )
  ) {
    trackPlaylistScenarioIncluded(
      playlist.playlistId,
      playlistScenarioId
    );
  }

  const ownedPlaylists =
    updatedPlaylists.filter(
      (item) =>
        item.profileId ===
        activeProfile.profileId
    );

    setSavedPlaylists(ownedPlaylists);
  setPlaylistScenarioId(null);
  setAppView("playlists");
}}

onBackToPlaylists={() => {
  setSelectedPlaylistId(null);
  setPlaylistScenarioId(null);
  setPlaylistAddTargetId(null);
  setAppView("playlists");
}}
/>
)}

{appView === "playlist_run_summary" &&
  activePlaylistRun !== null && (
    <PlaylistRunSummaryPage
      run={activePlaylistRun}
      attempts={profileHistory}
      onBackToPlaylists={() => {
        setActivePlaylistRun(null);
        setAppView("playlists");
      }}
    />
)}

{appView === "history" && (
  <HistoryPage
    history={profileHistory}
    playlistRuns={playlistRuns}
    onOpenAttempt={(attemptId) => {
      setSelectedAttemptId(attemptId);
      setAppView("attempt_detail");
    }}
    onOpenPlaylistRun={(playlistRunId) => {
      setSelectedPlaylistRunId(
        playlistRunId
      );
      setAppView(
        "playlist_run_detail"
      );
    }}
    onBackToProfile={() =>
      setAppView("profile")
    }
  />
)}

{appView === "playlist_run_detail" &&
  selectedPlaylistRun !== null && (
    <PlaylistRunDetailPage
      run={selectedPlaylistRun}
      attempts={profileHistory}
      onOpenAttempt={(attemptId) => {
        setSelectedAttemptId(attemptId);
        setAppView("attempt_detail");
      }}
      onBackToHistory={() => {
        setSelectedPlaylistRunId(null);
        setAppView("history");
      }}
    />
)}

{appView === "attempt_detail" &&
  selectedAttempt !== null && (
    <AttemptDetailPage
      attempt={selectedAttempt}
      onBackToHistory={() =>
        setAppView("history")
      }
    />
)}

{appView === "create_profile" && (
  <CreateProfilePage
    onBack={() => setAppView("profile")}
    onCreate={(profile) => {
      saveActiveProfile(profile);
      trackProfileCreated();
      setActiveProfile(profile);
      setAppView("profile");
    }}
  />
)}

      {appView === "simulator" && (
        <>
        {playlistScenario !== null && (
  <div
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 200,
      display: "grid",
      placeItems: "center",
      padding: "20px",
      background: "rgba(0, 0, 0, 0.68)",
    }}
  >
    <PlaylistChooser
  scenarioId={playlistScenario.id}
  scenarioLabel={playlistScenario.label}
  playlists={savedPlaylists}
      onChoosePlaylist={(playlistId) => {
        if (activeProfile === null) {
          return;
        }

        const playlistBeforeAdd =
          savedPlaylists.find(
            (playlist) =>
              playlist.playlistId === playlistId &&
              playlist.profileId === activeProfile.profileId
          );

        const wasAlreadyIncluded =
          playlistBeforeAdd?.scenarioIds.includes(
            playlistScenario.id
          ) ?? true;

        const updatedPlaylists =
          addScenarioToSavedPlaylist(
            playlistId,
            playlistScenario.id
          );

        if (
          !wasAlreadyIncluded &&
          updatedPlaylists.some(
            (playlist) =>
              playlist.playlistId === playlistId &&
              playlist.profileId === activeProfile.profileId &&
              playlist.scenarioIds.includes(playlistScenario.id)
          )
        ) {
          trackPlaylistScenarioIncluded(
            playlistId,
            playlistScenario.id
          );
        }

        const ownedPlaylists =
          updatedPlaylists.filter(
            (playlist) =>
              playlist.profileId ===
              activeProfile.profileId
          );

        setSavedPlaylists(ownedPlaylists);
        setPlaylistScenarioId(null);
      }}
      onCreateNewPlaylist={() => {
  setSelectedPlaylistId(null);
  setAppView("playlist_editor");
}}
      onClose={() => {
        setPlaylistScenarioId(null);
      }}
    />
  </div>
)}
      {/* ===== WELCOME ===== */}
{state.executionState === "LOBBY" &&
state.scenario === null &&
state.previewScenario === null &&
!showSelector && (
  <section
    style={{
      ...CARD.base,
      marginBottom: SPACE.md,
      padding: isMobile ? SPACE.md : SPACE.lg,
      background: COLORS.panelSoft,
    }}
  >
    <div>
      <h1
        style={{
          margin: 0,
          color: COLORS.text,
          fontSize: TEXT.section,
          lineHeight: 1.2,
        }}
      >
        Welcome
      </h1>


      <p
        style={{
          margin: `${SPACE.sm} 0 0`,
          color: COLORS.body,
          fontSize: TEXT.body,
          lineHeight: 1.6,
        }}
      >
        Practice real-world Help Desk tickets and IT support scenarios.
        <br />
        Perform a procedure, review the evidence from the result, and decide what procedure to perform next.
      </p>
    </div>
  </section>
)}

            {state.executionState === "LOBBY" &&
        state.scenario === null &&
        state.previewScenario === null &&
        !showSelector && (
          <section
            style={{
              ...CARD.base,
              marginBottom: SPACE.md,
              padding: isMobile ? SPACE.md : SPACE.xl,
              background: COLORS.panel,
            }}
          >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: SPACE.md,
              marginBottom: SPACE.xl,
            }}
          >
              <div
                aria-hidden="true"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: RADIUS.button,
                  display: "grid",
                  placeItems: "center",
                  color: COLORS.primary,
                  border: `1px solid ${COLORS.primaryStrong}`,
                  background: "rgba(109, 74, 255, 0.10)",
                  fontSize: TEXT.body,
                  fontWeight: 700,
                  flex: "0 0 auto",
                }}
              >
                1
              </div>

              <div>
                <h2
                  style={{
                    margin: 0,
                    color: COLORS.text,
                    fontSize: TEXT.title,
                    lineHeight: 1.2,
                  }}
                >
                  Choose Your Training
                </h2>

                <p
                  style={{
                    margin: `${SPACE.sm} 0 0`,
                    color: COLORS.body,
                    fontSize: TEXT.body,
                  }}
                >
                  Select how you want to learn and grow.
                </p>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)",
                gap: isMobile ? "14px" : "22px",
                marginBottom: "28px",
              }}
            >
              <button
  type="button"
  onClick={() => {
    setScenarioValidationReport(null);
    setValidationReportOriginMode(null);
    setValidationReportOriginScenarioId(null);
    setState((current) => ({
      ...current,
      mode: "practice",
      assessmentIntegrity: "maintained",
    }));
  }}
  style={{
    minHeight: "154px",
    display: "block",
    padding: SPACE.lg,
    textAlign: "left",
    fontFamily: "monospace",
    borderRadius: RADIUS.card,
    border:
      mode === "practice"
        ? `1px solid ${COLORS.practice}`
        : `1px solid ${COLORS.border}`,
    background:
      mode === "practice"
        ? "rgba(34, 197, 94, 0.10)"
        : COLORS.panel,
    color: COLORS.text,
    cursor: "pointer",
  }}
>
  <div>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE.md,
        marginBottom: SPACE.sm,
      }}
    >
      <strong
        style={{
          color: COLORS.practice,
          fontSize: "17px",
        }}
      >
        Practice Mode
      </strong>

      {mode === "practice" && (
        <span
          aria-label="Selected"
          style={{
            width: "24px",
            height: "24px",
            display: "grid",
            placeItems: "center",
            flex: "0 0 auto",
            borderRadius: RADIUS.pill,
            background: COLORS.practice,
            color: COLORS.appBg,
            fontSize: TEXT.body,
            fontWeight: 700,
          }}
        >
          ✓
        </span>
      )}
    </div>

    <div
      style={{
        color: COLORS.body,
        fontSize: TEXT.detail,
        lineHeight: 1.5,
      }}
    >
      Learn at your own pace with procedures, commands, and guided steps.
    </div>

    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: SPACE.sm,
        marginTop: SPACE.md,
      }}
    >
      {["Guided Steps", "Learn & Explore", "Build Confidence"].map(
        (item) => (
          <span
            key={item}
            style={{
              padding: "5px 8px",
              color: COLORS.body,
              fontSize: TEXT.label,
              border: `1px solid ${COLORS.border}`,
              borderRadius: RADIUS.pill,
              background: COLORS.panelSoft,
            }}
          >
            {item}
          </span>
        )
      )}
    </div>
  </div>
</button>

              <button
  type="button"
  onClick={() => {
    setScenarioValidationReport(null);
    setValidationReportOriginMode(null);
    setValidationReportOriginScenarioId(null);
    setState((current) => ({
      ...current,
      mode: "assessment",
      assessmentIntegrity: "maintained",
    }));
  }}
  style={{
    minHeight: "154px",
    display: "block",
    padding: SPACE.lg,
    textAlign: "left",
    fontFamily: "monospace",
    borderRadius: RADIUS.card,
    border:
      mode === "assessment"
        ? `1px solid ${COLORS.assessment}`
        : `1px solid ${COLORS.border}`,
    background:
      mode === "assessment"
        ? "rgba(96, 165, 250, 0.10)"
        : COLORS.panel,
    color: COLORS.text,
    cursor: "pointer",
  }}
>
  <div>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE.md,
        marginBottom: SPACE.sm,
      }}
    >
      <strong
        style={{
          color: COLORS.assessment,
          fontSize: "17px",
        }}
      >
        Assessment Mode
      </strong>

      {mode === "assessment" && (
        <span
          aria-label="Selected"
          style={{
            width: "24px",
            height: "24px",
            display: "grid",
            placeItems: "center",
            flex: "0 0 auto",
            borderRadius: RADIUS.pill,
            background: COLORS.assessment,
            color: COLORS.appBg,
            fontSize: TEXT.body,
            fontWeight: 700,
          }}
        >
          ✓
        </span>
      )}
    </div>

    <div
      style={{
        color: COLORS.body,
        fontSize: TEXT.detail,
        lineHeight: 1.5,
      }}
    >
      Test your skills by solving the issue on your own with no assistance.
    </div>

    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: SPACE.sm,
        marginTop: SPACE.md,
      }}
    >
      {["No Hints", "Realistic Experience", "See Your Score"].map(
        (item) => (
          <span
            key={item}
            style={{
              padding: "5px 8px",
              color: COLORS.body,
              fontSize: TEXT.label,
              border: `1px solid ${COLORS.border}`,
              borderRadius: RADIUS.pill,
              background: COLORS.panelSoft,
            }}
          >
            {item}
          </span>
        )
      )}
    </div>
  </div>
</button>
<button
  type="button"
onClick={() => {
  setScenarioValidationReport(null);
  setValidationReportOriginMode(null);
  setValidationReportOriginScenarioId(null);
  setState((current) => ({
    ...current,
    mode: "investigation",
    assessmentIntegrity: "maintained",
  }));
}}
  style={{
    minHeight: "154px",
    display: "block",
    padding: SPACE.lg,
    textAlign: "left",
    fontFamily: "monospace",
    borderRadius: RADIUS.card,
    border:
      mode === "investigation"
        ? `1px solid ${COLORS.primaryStrong}`
        : `1px solid ${COLORS.border}`,
    background:
      mode === "investigation"
        ? "rgba(109, 74, 255, 0.10)"
        : COLORS.panel,
    color: COLORS.text,
    cursor: "pointer",
  }}
>
  <div>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: SPACE.md,
        marginBottom: SPACE.sm,
      }}
    >
      <strong
        style={{
          color: COLORS.primary,
          fontSize: "17px",
        }}
      >
        Investigation Mode
      </strong>

      {mode === "investigation" && (
        <span
          aria-label="Selected"
          style={{
            width: "24px",
            height: "24px",
            display: "grid",
            placeItems: "center",
            flex: "0 0 auto",
            borderRadius: RADIUS.pill,
            background: COLORS.primary,
            color: COLORS.appBg,
            fontSize: TEXT.body,
            fontWeight: 700,
          }}
        >
          ✓
        </span>
      )}
    </div>

    <div
      style={{
        color: COLORS.body,
        fontSize: TEXT.detail,
        lineHeight: 1.5,
      }}
    >
      Investigate an incoming ticket without being shown the solution path.
    </div>

    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: SPACE.sm,
        marginTop: SPACE.md,
      }}
    >
      {["Mystery Ticket", "Gather Evidence", "Troubleshoot Freely"].map(
        (item) => (
          <span
            key={item}
            style={{
              padding: "5px 8px",
              color: COLORS.body,
              fontSize: TEXT.label,
              border: `1px solid ${COLORS.border}`,
              borderRadius: RADIUS.pill,
              background: COLORS.panelSoft,
            }}
          >
            {item}
          </span>
        )
      )}
    </div>
  </div>
</button>
            </div>

            <div
              style={{
                borderTop: `1px solid ${COLORS.border}`,
                paddingTop: SPACE.xl,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: SPACE.md,
                  marginBottom: SPACE.md,
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: RADIUS.button,
                    display: "grid",
                    placeItems: "center",
                    background: "rgba(109, 74, 255, 0.10)",
                    color: COLORS.primary,
                    border: `1px solid ${COLORS.primaryStrong}`,
                    fontSize: TEXT.body,
                    fontWeight: 700,
                    flex: "0 0 auto",
                  }}
                >
                  2
                </div>

                <div>
                <h3
                  style={{
                    margin: 0,
                    color: COLORS.text,
                    fontSize: TEXT.section,
                  }}
                >
                  {mode === "investigation"
                    ? "Start Investigation"
                    : "Choose a Scenario"}
                </h3>

                <p
                  style={{
                    margin: `${SPACE.sm} 0 0`,
                    color: COLORS.body,
                    fontSize: TEXT.body,
                  }}
                >
                  {mode === "investigation"
                    ? "Receive an unknown customer issue and diagnose the problem."
                    : "Pick a customer issue to work on."}
                </p>
              </div>
              </div>

              <button
                type="button"
onClick={() => {
  if (mode === "investigation") {
    const investigationScenario =
  pickRandomInvestigationScenario();

    if (
      investigationScenario === undefined ||
      !investigationScenario.selectCommand
    ) {
      return;
    }

const out = handleInput(
  state,
  investigationScenario.selectCommand
);

setState({
  ...out.state,
  investigationTicket: newInvestigationTicket(),
});

    setLog(
      buildLogBlock(
        buildScenarioPreview(
          investigationScenario,
          "investigation"
        )
      )
    );

    setScenarioValidationReport(null);
    setProcedureHelpPinned(false);
    setShowMobileProcedureHelp(false);
    setShowSelector(false);
    setOpenScenarioTypeId(null);
    setOpenBranchId(null);

    return;
  }

  setShowSelector(true);
  setOpenScenarioTypeId("standard");

  const standardType = scenarioTree.find(
    (type) => type.typeId === "standard"
  );

  setOpenBranchId(
    standardType?.branches[0]?.tierId ?? null
  );
  setProcedureHelpPinned(false);
  setShowMobileProcedureHelp(false);
  setLog(["Select a scenario to begin"]);
}}
                style={{
  width: "100%",
  minHeight: "88px",
  display: "grid",
  placeItems: "center",
  padding: SPACE.md,
  boxSizing: "border-box",
  fontFamily: "monospace",
  textAlign: "center",
  border: `1px dashed ${COLORS.border}`,
  borderRadius: RADIUS.card,
  background: COLORS.panelSoft,
  cursor: "pointer",
}}
>
  <div>
  <div
    style={{
      color: COLORS.primary,
      fontSize: TEXT.body,
      fontWeight: 700,
    }}
  >
    {mode === "investigation"
      ? "Start investigation"
      : "Pick a scenario"}
  </div>

  <div
    style={{
      marginTop: SPACE.sm,
      color: COLORS.muted,
      fontSize: TEXT.detail,
      fontWeight: 400,
    }}
  >
    {mode === "investigation"
      ? "Receive an incoming ticket without knowing the underlying scenario."
      : "Browse the scenario library to begin."}
  </div>
</div>
</button>
            </div>
          </section>
        )}
              {showSelector && (
<section
  style={{
    marginBottom: "16px",
    padding: isMobile ? "18px 12px" : "28px 32px",
    background: "transparent",
  }}
>
<div
  style={{
    display: "flex",
    flexDirection: "column",
    alignItems:
      isMobile ? "center" : "flex-start",
    textAlign:
      isMobile ? "center" : "left",
    gap: "14px",
    marginBottom: "24px",
    width: "100%",
    boxSizing: "border-box",
    position: "relative",
    zIndex: 1,
    background: "transparent",
  }}
>
            <button
              type="button"
              onClick={() => {
                setState((current) => ({
                  ...current,
                  scenario: null,
                  previewScenario: null,
                }));

                setScenarioValidationReport(null);
                setShowSelector(false);

                const defaultScenarioType = scenarioTree.find(
                  (scenarioType) => scenarioType.enabled
                );

setOpenScenarioTypeId(defaultScenarioType?.typeId ?? null);
setOpenBranchId(defaultScenarioType?.branches[0]?.tierId ?? null);
                setLog([]);
              }}
              style={{
                fontFamily: "monospace",
                fontSize: "13px",
                color: "#a78bfa",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 0,
              }}
            >
              ← Back to Home
            </button>

<div
  style={{
    display: "flex",
    flexDirection: isMobile ? "column" : "row",
    alignItems: "center",
    alignSelf: "center",
    width: isMobile ? "100%" : "auto",
    border: "1px solid #2a2a2a",
    borderRadius: isMobile ? "10px" : "999px",
    overflow: "hidden",
    background: "rgba(255, 255, 255, 0.03)",
  }}
>
              <button
                type="button"
                onClick={() => {
                  setScenarioValidationReport(null);
                  setValidationReportOriginMode(null);
                  setValidationReportOriginScenarioId(null);
                  setState((current) => ({
                    ...current,
                    mode: "practice",
                    assessmentIntegrity: "maintained",
                  }));
                }}
                style={{
                  width: isMobile ? "100%" : "auto",
                  minWidth: isMobile ? 0 : "170px",
                  padding: "10px 16px",
                  fontFamily: "monospace",
                  fontSize: TEXT.detail,
                  color:
                    mode === "practice"
                      ? COLORS.practice
                      : COLORS.muted,
                  background:
                    mode === "practice"
                      ? "rgba(34, 197, 94, 0.10)"
                      : "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                ◇ Practice Mode
              </button>

              <button
                type="button"
                onClick={() => {
                  setScenarioValidationReport(null);
                  setValidationReportOriginMode(null);
                  setValidationReportOriginScenarioId(null);
                  setState((current) => ({
                    ...current,
                    mode: "assessment",
                    assessmentIntegrity: "maintained",
                  }));
                }}
                style={{
                  width: isMobile ? "100%" : "auto",
                  minWidth: isMobile ? 0 : "190px",
                  padding: "10px 16px",
                  fontFamily: "monospace",
                  fontSize: TEXT.detail,
                  color:
                    mode === "assessment"
                      ? COLORS.assessment
                      : COLORS.muted,
                  background:
                    mode === "assessment"
                      ? "rgba(96, 165, 250, 0.10)"
                      : "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                ⚖ Assessment Mode
              </button>
            </div>
          </div>

<div
  style={{
    marginBottom: "18px",
    textAlign:
      isMobile ? "center" : "left",
  }}
>
  <h2
    style={{
      margin: "0 0 6px",
      color: "#f5f7fb",
      fontSize: "24px",
      lineHeight: 1.2,
    }}
  >
    Select a Scenario
  </h2>

  <p
    style={{
      margin: "0 0 18px",
      color: "#9aa4b2",
      fontSize: "14px",
      lineHeight: 1.6,
    }}
  >
    Browse the training library and choose a scenario.
  </p>

  <div
    style={{
      marginBottom: "12px",
      color: "#f5f7fb",
      fontSize: "16px",
      fontWeight: 700,
    }}
  >
    Scenario Type
  </div>

            <div
              style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              {scenarioTree.map((scenarioType) => (
                <button
                  key={scenarioType.typeId}
                  type="button"
                  onClick={() => {
                    if (scenarioType.typeId === "chaos") {
                    const investigationScenario =
  pickRandomInvestigationScenario();

                    if (!investigationScenario?.selectCommand) return;

                    const investigationState: SimState = {
                      ...initialState(),
                      mode: "investigation",
                    };

                    const out = handleInput(
                      investigationState,
                      investigationScenario.selectCommand
                    );

                    setState({
                      ...out.state,
                      investigationTicket: newInvestigationTicket(),
                    });

                    setLog(
                      buildLogBlock(
                        buildScenarioPreview(investigationScenario, "investigation")
                      )
                    );

                    setScenarioValidationReport(null);
                    setProcedureHelpPinned(false);
                    setShowMobileProcedureHelp(false);
                    setShowSelector(false);
                    setOpenScenarioTypeId(null);
                    setOpenBranchId(null);

                    return;
                  }

                    if (!scenarioType.enabled) return;

                    setOpenScenarioTypeId(scenarioType.typeId);
                    setOpenBranchId(scenarioType.branches[0]?.tierId ?? null);
                  }}
                  style={{
                    minWidth: "150px",
                    padding: "10px 18px",
                    fontFamily: "monospace",
                    fontSize: TEXT.detail,
                    fontWeight: 700,
                    color:
                      openScenarioTypeId === scenarioType.typeId
                        ? COLORS.text
                        : COLORS.body,
                    background:
                      openScenarioTypeId === scenarioType.typeId
                        ? "rgba(109, 74, 255, 0.18)"
                        : COLORS.panel,
                    border:
                      openScenarioTypeId === scenarioType.typeId
                        ? `1px solid ${COLORS.primaryStrong}`
                        : `1px solid ${COLORS.border}`,
                    borderRadius: RADIUS.button,
                    opacity: scenarioType.enabled || scenarioType.typeId === "chaos" ? 1 : 0.45,
                    cursor:
                      scenarioType.enabled || scenarioType.typeId === "chaos"
                        ? "pointer"
                        : "default",
                  }}
                >
                  {scenarioType.typeLabel}
                </button>
              ))}
            </div>
          </div>

<div
  style={{
    display: "grid",
    gridTemplateColumns:
      isMobile ? "1fr" : "280px 1fr",
    gap: isMobile ? "18px" : "24px",
    alignItems: "start",
  }}
>
            <div
              style={{
                minHeight: "320px",
                padding: isMobile ? "0" : SPACE.md,
                border:
                  isMobile ? "none" : `1px solid ${COLORS.border}`,
                borderRadius: isMobile ? 0 : RADIUS.card,
                background:
                  isMobile
                    ? "transparent"
                    : COLORS.panel,
              }}
            >
              <div
                style={{
                  marginBottom: SPACE.md,
                  color: COLORS.text,
                  fontSize: TEXT.body,
                  fontWeight: 700,
                }}
              >
                Categories
              </div>

              {openScenarioTypeId === null ? (
                <div
                  style={{
                    color: "#9aa4b2",
                    fontSize: "13px",
                    lineHeight: 1.6,
                  }}
                >
                  Select a scenario type above.
                </div>
              ) : (
                scenarioTree
                  .find((scenarioType) => scenarioType.typeId === openScenarioTypeId)
                  ?.branches.map((branch) => (
                    <button
                      key={branch.tierId}
                      type="button"
                      onClick={() => {
                        setOpenBranchId((prev) =>
                          prev === branch.tierId ? null : branch.tierId
                        );
                      }}
                      style={{
                        width: "100%",
                        display: "block",
                        textAlign: "left",
                        marginBottom: SPACE.sm,
                        padding: "12px 14px",
                        fontFamily: "monospace",
                        fontSize: TEXT.detail,
                        color:
                          openBranchId === branch.tierId
                            ? COLORS.text
                            : COLORS.body,
                        background:
                          openBranchId === branch.tierId
                            ? "rgba(109, 74, 255, 0.18)"
                            : "transparent",
                        border:
                          openBranchId === branch.tierId
                            ? `1px solid ${COLORS.primaryStrong}`
                            : "1px solid transparent",
                        borderRadius: RADIUS.button,
                        cursor: "pointer",
                      }}
                    >
                      {branch.tierLabel}
                    </button>
                  ))
              )}
            </div>

            <div
              style={{
                minHeight: "320px",
                padding: isMobile ? "0" : SPACE.md,
                border:
                  isMobile ? "none" : `1px solid ${COLORS.border}`,
                borderRadius: isMobile ? 0 : RADIUS.card,
                background:
                  isMobile
                    ? "transparent"
                    : COLORS.panelSoft,
              }}
            >
              {openBranchId === null ? (
                <div
                  style={{
                    color: COLORS.muted,
                    fontSize: TEXT.detail,
                    lineHeight: 1.6,
                  }}
                >
                  Select a category to see scenarios.
                </div>
              ) : (
                scenarioTree
  .find((scenarioType) => scenarioType.typeId === openScenarioTypeId)
  ?.branches.find((branch) => branch.tierId === openBranchId)
  ?.scenarios.map((scenario) => (
  <div
    key={scenario.id}
    style={{
      display: "flex",
      alignItems: "stretch",
      gap: "8px",
      marginBottom: SPACE.sm,
    }}
  >
    <button
      type="button"
      onClick={() => {
  if (
    playlistAddTargetId !== null &&
    activeProfile !== null
  ) {
    const playlistBeforeAdd =
      savedPlaylists.find(
        (playlist) =>
          playlist.playlistId === playlistAddTargetId
      );

    const wasAlreadyIncluded =
      playlistBeforeAdd?.scenarioIds.includes(
        scenario.id
      ) ?? true;

    const updatedPlaylists =
      addScenarioToSavedPlaylist(
        playlistAddTargetId,
        scenario.id
      );

    if (
      !wasAlreadyIncluded &&
      updatedPlaylists.some(
        (playlist) =>
          playlist.playlistId === playlistAddTargetId &&
          playlist.scenarioIds.includes(scenario.id)
      )
    ) {
      trackPlaylistScenarioIncluded(
        playlistAddTargetId,
        scenario.id
      );
    }

    const ownedPlaylists =
      updatedPlaylists.filter(
        (playlist) =>
          playlist.profileId ===
          activeProfile.profileId
      );

    setSavedPlaylists(ownedPlaylists);

    setPlaylistAddTargetId(null);
    setShowSelector(false);
    setOpenScenarioTypeId(null);
    setOpenBranchId(null);
    setLog([]);

    setAppView("playlist_editor");
    return;
  }

  const command = scenario.selectCommand;

  if (!command) return;

  const out = handleInput(state, command);

  setState(out.state);
  setLog(
    buildLogBlock(
      buildScenarioPreview(scenario, mode)
    )
  );
  setScenarioValidationReport(null);
  setShowSelector(false);
  setOpenScenarioTypeId(null);
  setOpenBranchId(null);
}}
      style={{
        flex: 1,
        display: "block",
        textAlign: "left",
        padding: "14px 16px",
        fontFamily: "monospace",
        color: COLORS.text,
        background: COLORS.panel,
        border: `1px solid ${COLORS.border}`,
        borderRadius: RADIUS.card,
        cursor: "pointer",
      }}
    >
      <div
  style={{
    fontSize: TEXT.body,
    fontWeight: 700,
    marginBottom: SPACE.sm,
  }}
>
  {scenario.label}
  {CURRENT_STANDARD_SCENARIO_IDS.has(scenario.id) && (
    <span
      title="Updated to V2 standards"
      style={{
        color: "#eab308",
        marginLeft: "6px",
        fontSize: "12px",
      }}
    >
      ★
    </span>
  )}
</div>

      <div
        style={{
          fontSize: TEXT.label,
          color: COLORS.muted,
          marginBottom: SPACE.sm,
        }}
      >
        {scenario.level} • {scenario.estimatedTime}
      </div>

      <div
        style={{
          fontSize: TEXT.label,
          color: COLORS.body,
          lineHeight: 1.5,
        }}
      >
        {scenario.description}
      </div>
    </button>

    {activeProfile !== null &&
  playlistAddTargetId === null && (
      <button
        type="button"
        title="Save to playlist"
        aria-label={`Save ${scenario.label} to playlist`}
        onClick={() => {
          setPlaylistScenarioId(scenario.id);
        }}
        style={{
          width: "44px",
          flex: "0 0 44px",
          display: "grid",
          placeItems: "center",
          fontFamily: "monospace",
          fontSize: "22px",
          fontWeight: 700,
          color: "#a78bfa",
          background: "rgba(109, 74, 255, 0.08)",
          border: "1px solid #2a2a2a",
          borderRadius: "10px",
          cursor: "pointer",
        }}
      >
        +
      </button>
    )}
  </div>
))
              )}
            </div>
          </div>
        </section>
      )}



{showState3Preview && previewScenarioDetails && (
<section
  style={{
    marginBottom: "16px",
    padding: isMobile ? "18px 12px" : "28px 32px",
    border: "none",
    borderRadius: 0,
    background: "transparent",
  }}
>

    <div style={{ marginBottom: "22px" }}>
      <h2
        style={{
          margin: "0 0 6px",
          color: "#f5f7fb",
          fontSize: "24px",
          lineHeight: 1.2,
        }}
    >
      {mode === "investigation"
        ? "Incoming Ticket"
        : "Scenario Preview"}
    </h2>

    <p
      style={{
        margin: 0,
        color: "#9aa4b2",
        fontSize: "14px",
        lineHeight: 1.6,
      }}
    >
      {mode === "investigation"
        ? "Review the incoming request before accepting it."
        : "Review the scenario before starting your simulation."}
    </p>
    </div>

    <button
      type="button"
onClick={() => {
  setScenarioValidationReport(null);

  if (mode === "investigation") {
    setState((current) => ({
      ...current,
      scenario: null,
      previewScenario: null,
    }));

    setShowSelector(false);
    setOpenScenarioTypeId(null);
    setOpenBranchId(null);
    setLog([]);

    return;
  }

  const defaultScenarioType = scenarioTree.find(
    (scenarioType) => scenarioType.enabled
  );

  setShowSelector(true);
  setOpenScenarioTypeId(defaultScenarioType?.typeId ?? null);
  setOpenBranchId(defaultScenarioType?.branches[0]?.tierId ?? null);
  setLog(["Select a scenario to begin"]);
}}
            style={{
              marginBottom: "22px",
              fontFamily: "monospace",
              color: "#a78bfa",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {mode === "investigation"
            ? "← Back to Home"
            : "← Back to Scenario Library"}
          </button>

          <div
  style={{
    marginBottom: SPACE.md,
    padding: SPACE.md,
    border: `1px solid ${COLORS.border}`,
    borderRadius: RADIUS.card,
    background: COLORS.panelSoft,
  }}
>
  <div
  style={{
    marginBottom: SPACE.xs,
    color: COLORS.muted,
    fontSize: TEXT.label,
  }}
>
  {mode === "investigation"
    ? "Incoming ticket:"
    : "Scenario selected:"}
</div>

<div
  style={{
    color: COLORS.text,
    fontSize: TEXT.section,
    fontWeight: 700,
    lineHeight: 1.3,
  }}
>
{mode === "investigation" ? (
  <>
    <div>
      {state.investigationTicket?.ticketNumber ?? "Incoming Ticket"}
    </div>

    <div
      style={{
        marginTop: SPACE.xs,
        color: COLORS.body,
        fontSize: TEXT.body,
        fontWeight: 400,
      }}
    >
      Customer:{" "}
      {state.investigationTicket?.customerName ?? "Customer"}
    </div>
  </>
) : (
  `${previewScenarioDetails.label} — Standard`
)}
</div>
</div>

{mode !== "investigation" && (
<div
  style={{
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.md,
    marginBottom: SPACE.lg,
    padding: SPACE.md,
    border: `1px solid ${COLORS.border}`,
    borderRadius: RADIUS.card,
    background: COLORS.panelSoft,
  }}
>
  <div>
    <div
      style={{
        color: COLORS.text,
        fontSize: TEXT.body,
        fontWeight: 700,
      }}
    >
      Training Mode
    </div>

    <div
      style={{
        marginTop: SPACE.xs,
        color: COLORS.muted,
        fontSize: TEXT.label,
      }}
    >
      Choose how you want to run this scenario.
    </div>
  </div>

  <div
    style={{
      display: "flex",
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.pill,
      overflow: "hidden",
      background: COLORS.panel,
    }}
  >
    <button
      type="button"
      onClick={() => {
        setScenarioValidationReport(null);
        setValidationReportOriginMode(null);
        setValidationReportOriginScenarioId(null);
        setState((current) => ({
          ...current,
          mode: "practice",
          assessmentIntegrity: "maintained",
        }));
      }}
      style={{
        minWidth: "150px",
        padding: "10px 16px",
        fontFamily: "monospace",
        fontSize: TEXT.detail,
        color:
          mode === "practice"
            ? COLORS.practice
            : COLORS.muted,
        background:
          mode === "practice"
            ? "rgba(34, 197, 94, 0.10)"
            : "transparent",
        border: "none",
        cursor: "pointer",
      }}
    >
      {mode === "practice" ? "✓ " : ""}
      Practice Mode
    </button>

    <button
      type="button"
      onClick={() => {
        setScenarioValidationReport(null);
        setValidationReportOriginMode(null);
        setValidationReportOriginScenarioId(null);
        setState((current) => ({
          ...current,
          mode: "assessment",
          assessmentIntegrity: "maintained",
        }));
      }}
      style={{
        minWidth: "170px",
        padding: "10px 16px",
        fontFamily: "monospace",
        fontSize: TEXT.detail,
        color:
          mode === "assessment"
            ? COLORS.assessment
            : COLORS.muted,
        background:
          mode === "assessment"
            ? "rgba(96, 165, 250, 0.10)"
            : "transparent",
        border: "none",
        cursor: "pointer",
      }}
    >
      {mode === "assessment" ? "✓ " : ""}
      Assessment Mode
    </button>
  </div>
</div>
)}


{mode !== "investigation" && (
<div
  style={{
    display: "grid",
    gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
    gap: SPACE.md,
    marginBottom: SPACE.md,
    width: "100%",
    boxSizing: "border-box",
  }}
>
  <div
    style={{
      padding: isMobile ? "10px" : SPACE.lg,
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.card,
      background: COLORS.panelSoft,
    }}
  >
    <h3
      style={{
        margin: `0 0 ${SPACE.md}`,
        color: COLORS.text,
        fontSize: STATE3_TEXT.heading,
        lineHeight: 1.2,
      }}
    >
      Skill Focus
    </h3>

    {previewScenarioDetails.skillFocus.map((skill) => (
      <div
        key={skill}
        style={{
          display: "flex",
          alignItems: "center",
          gap: SPACE.sm,
          marginBottom: SPACE.sm,
          color: COLORS.body,
          fontSize: STATE3_TEXT.body,
          lineHeight: STATE3_TEXT.lineHeight,
          whiteSpace: "pre-line",
          overflowWrap: "break-word",
        }}
      >
        <span style={{ color: COLORS.practice }}>✓</span>
        <span>{skill}</span>
      </div>
    ))}

    <hr style={STATE3_DIVIDER} />

    <h3
      style={{
        margin: `0 0 ${SPACE.sm}`,
        color: COLORS.text,
        fontSize: STATE3_TEXT.heading,
        lineHeight: 1.2,
      }}
    >
      Scenario Context
    </h3>

    <p
      style={{
        margin: 0,
        color: COLORS.body,
        fontSize: STATE3_TEXT.body,
        lineHeight: STATE3_TEXT.lineHeight,
      }}
    >
      {previewScenarioDetails.scenarioContext}
    </p>

    <hr style={STATE3_DIVIDER} />

    <h3
      style={{
        margin: `0 0 ${SPACE.sm}`,
        color: COLORS.text,
        fontSize: STATE3_TEXT.heading,
        lineHeight: 1.2,
      }}
    >
      Success Outcome
    </h3>

    <p
      style={{
        margin: 0,
        color: COLORS.body,
        fontSize: STATE3_TEXT.body,
        lineHeight: STATE3_TEXT.lineHeight,
      }}
    >
      {previewScenarioDetails.successOutcome}
    </p>
  </div>

  <div
    style={{
      padding: isMobile ? "10px" : SPACE.lg,
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.card,
      background: COLORS.panelSoft,
    }}
  >
    <h3
      style={{
        margin: `0 0 ${SPACE.md}`,
        color: COLORS.text,
        fontSize: STATE3_TEXT.heading,
        lineHeight: 1.2,
      }}
    >
      Expected Procedure
    </h3>

    {mode === "practice" ? (
      previewScenarioDetails.previewSteps.map((step, index) => (
        <div
          key={`${step}-${index}`}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: SPACE.md,
            padding: `${SPACE.md} 0`,
            borderBottom:
              index < previewScenarioDetails.previewSteps.length - 1
                ? `1px solid ${COLORS.border}`
                : "none",
            color: COLORS.body,
            fontSize: STATE3_TEXT.body,
            lineHeight: STATE3_TEXT.lineHeight,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              width: "26px",
              height: "26px",
              border: `1px solid ${COLORS.practiceStrong}`,
              borderRadius: "50%",
              color: COLORS.practice,
              fontSize: TEXT.label,
              fontWeight: 700,
            }}
          >
            {index + 1}
          </div>

          <span>{getPreviewStepLabel(step)}</span>
        </div>
      ))
    ) : (
      <div
        style={{
          padding: SPACE.md,
          border: `1px solid ${COLORS.border}`,
          borderRadius: RADIUS.button,
          background: COLORS.panel,
          color: COLORS.muted,
          fontSize: STATE3_TEXT.body,
          lineHeight: STATE3_TEXT.lineHeight,
        }}
      >
        Procedure preview is hidden in Assessment Mode.
      </div>
    )}
  </div>
</div>
)}

<div
  style={{
    marginTop: SPACE.lg,
  }}
>
  <button
    type="button"
    onClick={() => runCommand("start")}
    style={{
      width: "100%",
      padding: "14px 18px",
      fontFamily: "monospace",
      fontSize: TEXT.body,
      fontWeight: 700,
      color: COLORS.text,
      background: COLORS.primary,
      border: `1px solid ${COLORS.primaryStrong}`,
      borderRadius: RADIUS.button,
      cursor: "pointer",
    }}
  >
    Accept Ticket
  </button>

  {developerToolsEnabled && (
  <div
    style={{
      marginTop: SPACE.lg,
      paddingTop: SPACE.md,
      borderTop: `1px solid ${COLORS.border}`,
    }}
  >
    <button
      type="button"
      onClick={() =>
        setShowDeveloperTools((current) => !current)
      }
      aria-expanded={showDeveloperTools}
      style={{
        display: "flex",
        alignItems: "center",
        gap: SPACE.sm,
        padding: "8px 0",
        fontFamily: "monospace",
        fontSize: TEXT.label,
        fontWeight: 700,
        color: COLORS.muted,
        background: "transparent",
        border: "none",
        cursor: "pointer",
      }}
    >
      <span aria-hidden="true">
        {showDeveloperTools ? "▾" : "▸"}
      </span>

      <span>Developer Tools</span>
    </button>

    {showDeveloperTools && (
      <div
        style={{
          marginTop: SPACE.sm,
          padding: SPACE.md,
          border: `1px solid ${COLORS.border}`,
          borderRadius: RADIUS.card,
          background: COLORS.panelSoft,
        }}
      >
        <button
          type="button"
          onClick={runCurrentScenarioValidation}
          style={{
            fontFamily: "monospace",
            padding: "10px 16px",
            border: `1px solid ${COLORS.border}`,
            borderRadius: RADIUS.button,
            background: COLORS.panel,
            color: COLORS.body,
            cursor: "pointer",
          }}
        >
          Run Combined Test
        </button>

        {scenarioValidationReport && (
  <section
    style={{
      marginTop: "14px",
      padding: "16px",
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.card,
      background: COLORS.panelSoft,
    }}
  >
    <h3
  style={{
    margin: `0 0 ${SPACE.md}`,
    color: COLORS.text,
    fontSize: STATE3_TEXT.heading,
  }}
>
  Combined Test:{" "}
  <span
    style={{
      color:
        scenarioValidationReport.status === "PASS"
          ? COLORS.success
          : "#f87171",
    }}
  >
    {scenarioValidationReport.status}
  </span>
</h3>

    {"matchedSteps" in scenarioValidationReport &&
    scenarioValidationReport.status === "PASS" ? (
      <div
        style={{
          color: COLORS.body,
          fontSize: STATE3_TEXT.body,
          lineHeight: STATE3_TEXT.lineHeight,
        }}
      >
        <div>
          <strong>Golden Path:</strong>{" "}
          {scenarioValidationReport.steps.filter(
            (step) =>
              step.phase === "correct" && step.matched
          ).length}
          /
          {scenarioValidationReport.steps.filter(
            (step) => step.phase === "correct"
          ).length}
          {" — "}
          {scenarioValidationReport.finalCompletion ?? "Not completed"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Golden Path score:</strong>{" "}
          {scenarioValidationReport.finalScore ?? "N/A"}/10
        </div>

        <div style={{ marginTop: SPACE.md }}>
          <strong>Negative Tests:</strong>{" "}
          {scenarioValidationReport.steps.filter(
            (step) =>
              (step.phase === "repeat" ||
                step.phase === "wrong-order") &&
              step.matched
          ).length}
          /
          {scenarioValidationReport.steps.filter(
            (step) =>
              step.phase === "repeat" ||
              step.phase === "wrong-order"
          ).length}
          {" — Repeat and wrong-order checks"}
        </div>

        <div style={{ marginTop: SPACE.md }}>
          <strong>Total checks passed:</strong>{" "}
          {scenarioValidationReport.matchedSteps}/
          {scenarioValidationReport.totalSteps}
        </div>
      </div>
    ) : "procedureCommandCount" in scenarioValidationReport ? (
      <div
        style={{
          color: COLORS.body,
          fontSize: STATE3_TEXT.body,
          lineHeight: STATE3_TEXT.lineHeight,
        }}
      >
        <div>
          <strong>Procedures:</strong>{" "}
          {scenarioValidationReport.procedureCommandsPassed}/
          {scenarioValidationReport.procedureCommandCount}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Related commands:</strong>{" "}
          {scenarioValidationReport.relatedCommandsPassed}/
          {scenarioValidationReport.relatedCommandCount}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Repeat checks:</strong>{" "}
          {scenarioValidationReport.repeatChecksPassed}/
          {scenarioValidationReport.repeatChecks}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>PASS path:</strong>{" "}
          {scenarioValidationReport.passCompletion ?? "Not reached"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>PASS score:</strong>{" "}
          {scenarioValidationReport.passScore ?? "N/A"}
          {" | Mistakes: "}
          {scenarioValidationReport.passMistakes ?? "N/A"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>DENY count:</strong>{" "}
          {scenarioValidationReport.denyCount}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Senior takeover:</strong>{" "}
          {scenarioValidationReport.takeoverReached ? "Reached" : "Not reached"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>FAIL path:</strong>{" "}
          {scenarioValidationReport.failCompletion ?? "Not reached"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>FAIL score:</strong>{" "}
          {scenarioValidationReport.failScore ?? "N/A"}
          {" | Mistakes: "}
          {scenarioValidationReport.failMistakes ?? "N/A"}
        </div>

        {scenarioValidationReport.failure && (
          <div style={{ marginTop: SPACE.md, color: "#f87171" }}>
            <strong>Failure:</strong>{" "}
            {scenarioValidationReport.failure.phase}
            {" — Expected: "}
            {scenarioValidationReport.failure.expected}
            {" | Actual: "}
            {scenarioValidationReport.failure.actual}
          </div>
        )}
      </div>
    ) : (
      <div
        style={{
          color: COLORS.body,
          fontSize: STATE3_TEXT.body,
          lineHeight: STATE3_TEXT.lineHeight,
        }}
      >
        <div>
          <strong>Failed step:</strong>{" "}
          {scenarioValidationReport.failure?.stepNumber ?? "Unknown"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Phase:</strong>{" "}
          {scenarioValidationReport.failure?.phase ?? "Unknown"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Input:</strong>{" "}
          {scenarioValidationReport.failure?.input ?? "Unknown"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Expected:</strong>{" "}
          {scenarioValidationReport.failure?.expected ?? "Unknown"}
        </div>

        <div style={{ marginTop: SPACE.sm }}>
          <strong>Actual:</strong>{" "}
          {scenarioValidationReport.failure?.actual ?? "Unknown"}
        </div>
      </div>
    )}
    <div
  style={{
    marginTop: SPACE.lg,
    paddingTop: SPACE.md,
    borderTop: `1px solid ${COLORS.border}`,
  }}
>
  <h4
    style={{
      margin: `0 0 ${SPACE.md}`,
      fontFamily: "monospace",
      fontSize: TEXT.label,
      color: COLORS.body,
    }}
  >
    Full Test Transcript
  </h4>

  <div
    style={{
      display: "flex",
      flexDirection: "column",
      gap: SPACE.md,
    }}
  >
    {scenarioValidationReport.transcript.map((entry, index) => {
      const currentReportScenarioId =
        previewScenarioDetails?.id ?? activeScenarioId;
      const reportIsPractice =
        state.mode === "practice" &&
        validationReportOriginMode === "practice" &&
        validationReportOriginScenarioId === scenarioValidationReport.scenarioId &&
        currentReportScenarioId === scenarioValidationReport.scenarioId;
      const structuredPresentation =
        entry.phase === "correct" &&
        entry.procedureResult &&
        reportIsPractice
          ? entry.procedureResult
          : null;

      return (
        <div
          key={`${scenarioValidationRunKey}-${entry.phase}-${entry.stepNumber}-${entry.input}-${index}`}
          style={{
            padding: SPACE.md,
            border: `1px solid ${COLORS.border}`,
            borderRadius: RADIUS.button,
            background: COLORS.panel,
          }}
        >
          <div
            style={{
              fontFamily: "monospace",
              fontSize: TEXT.label,
              fontWeight: 700,
              color: COLORS.muted,
              marginBottom: SPACE.sm,
            }}
          >
            {entry.phase.toUpperCase()} · {entry.input} ·{" "}
            {entry.decision}
          </div>

          {structuredPresentation ? (
            <>
              <ProcedureResult
                title={`Validated procedure:\n${structuredPresentation.scenarioId === "dns_lookup_website_not_opening" && structuredPresentation.command === "nslookup"
                  ? "nslookup portal.office.example"
                  : structuredPresentation.scenarioId === "dns_lookup_website_not_opening" && structuredPresentation.command === "test_internet_connection"
                    ? "Test Website Access and Confirm Resolution"
                    : getPreviewStepLabel(structuredPresentation.command)}`}
                technicianEntry={structuredPresentation.technicianEntry}
                systemResult={structuredPresentation.systemResult}
                technicalOutput={structuredPresentation.technicalOutput}
                technicalLines={structuredPresentation.technicalLines}
                annotations={structuredPresentation.annotations}
                learnMore={structuredPresentation.learnMore}
                showEducationalContainers={true}
                defaultExpanded={true}
              />
              <div
                style={{
                  marginTop: SPACE.md,
                  paddingTop: SPACE.sm,
                  borderTop: `1px solid ${COLORS.border}`,
                }}
              >
                <div
                  style={{
                    color: COLORS.text,
                    fontSize: TEXT.detail,
                    fontWeight: 700,
                    marginBottom: SPACE.sm,
                  }}
                >
                  Evidence Gathered
                </div>
                {(entry.evidenceSnapshot ?? []).length === 0 ? (
                  <div style={{ color: COLORS.muted, fontSize: TEXT.detail }}>
                    No meaningful evidence gathered yet.
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: SPACE.xs }}>
                    {(entry.evidenceSnapshot ?? []).map((item, evidenceIndex) => (
                      <div
                        key={`${item.id}-${evidenceIndex}`}
                        style={{ color: COLORS.body, fontSize: TEXT.detail }}
                      >
                        ✓ {item.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div
              style={{
                whiteSpace: "pre-wrap",
                fontSize: STATE3_TEXT.body,
                lineHeight: STATE3_TEXT.lineHeight,
                color: COLORS.body,
              }}
            >
              {entry.message || "(No message returned)"}
            </div>
          )}
        </div>
      );
    })}
  </div>
</div>
    </section>
        )}
      </div>
    )}
  </div>
  )}
</div>

                </section>
      )}
      {state.executionState === "RUNNING" &&
  isMobile &&
  showMobileProcedureHelp && (
    <section
      style={{
        ...CARD.base,
        marginBottom: SPACE.md,
        padding: SPACE.md,
      }}
    >
      <button
        type="button"
onClick={() => {
  setProcedureHelpPinned(false);
  setShowMobileProcedureHelp(false);
}}
        style={{
          ...BUTTON.secondary,
          width: "100%",
          marginBottom: SPACE.md,
          border: `1px solid ${COLORS.practiceStrong}`,
          color: COLORS.practice,
        }}
      >
        ← Back to Scenario
      </button>

      <h3
        style={{
          margin: `0 0 ${SPACE.md}`,
          color: COLORS.text,
          fontSize: STATE4_TEXT.section,
          lineHeight: 1.25,
        }}
      >
        Procedure Help
      </h3>

      <div
        style={{
          padding: SPACE.md,
          border: `1px solid ${COLORS.border}`,
          borderRadius: RADIUS.button,
          background: COLORS.panelSoft,
          color: COLORS.body,
          fontSize: STATE4_TEXT.detail,
          lineHeight: STATE4_TEXT.lineHeight,
        }}
      >
        <div style={{ marginBottom: SPACE.sm, fontWeight: "bold" }}>
          Accepted inputs for this step:
        </div>

        {parserAliasHelp.map((item) => (
          <div key={item.command} style={{ marginTop: SPACE.sm }}>
            <div style={{ fontWeight: "bold" }}>{item.label}</div>

            {item.aliases.map((alias) => (
              <div key={alias} style={{ marginLeft: "10px" }}>
                - {alias}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )}
{state.executionState === "RUNNING" &&
  !(isMobile && showMobileProcedureHelp) && (
<section
  className="active-ticket-panel"
  style={{
    ...CARD.base,
    marginBottom: SPACE.md,
    padding: SPACE.sm,
    background: COLORS.panelSoft,
  }}
>
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          alignItems: isMobile ? "stretch" : "flex-start",
          justifyContent: "space-between",
          gap: SPACE.md,
        }}
      >
        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <div
  style={{
    marginBottom: SPACE.xs,
    color: COLORS.muted,
    fontSize: TEXT.label,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.6px",
  }}
>
  {mode === "investigation"
    ? "Incoming Ticket"
    : "Active Ticket"}
</div>

<h2
  style={{
    margin: 0,
    color: COLORS.text,
    fontSize: STATE4_TEXT.title,
    lineHeight: 1.25,
    overflowWrap: "anywhere",
  }}
>
  {mode === "investigation" ? (
    state.investigationTicket?.ticketNumber ?? "Incoming Ticket"
  ) : (
    <>
      {activeScenarioId
        ? getScenarioLabel(activeScenarioId)
        : "Active Scenario"}{" "}
      —{" "}
      {activeScenarioId
        ? getScenarioTypeDisplayLabel(activeScenarioId)
        : "Standard"}
    </>
  )}
</h2>

          <div
style={{
  display: "grid",
  gap: SPACE.xs,
  marginTop: SPACE.sm,
  minWidth: 0,
}}
>
  {mode === "investigation" ? (
    <div
      style={{
        color: COLORS.body,
        fontSize: STATE4_TEXT.body,
        lineHeight: STATE4_TEXT.lineHeight,
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <strong
        style={{
          color: COLORS.assessmentStrong,
        }}
      >
        Customer:
      </strong>{" "}
      {state.investigationTicket?.customerName ?? "Customer"}
    </div>
  ) : (
    <>
      <div
        style={{
          color: COLORS.body,
          fontSize: STATE4_TEXT.body,
          lineHeight: STATE4_TEXT.lineHeight,
          minWidth: 0,
          overflowWrap: "anywhere",
        }}
      >
        <strong
          style={{
            color: COLORS.assessmentStrong,
          }}
        >
          Customer Issue:
        </strong>{" "}
        {previewScenarioDetails?.scenarioContext ??
          "Customer issue is active."}
      </div>

      <div
        style={{
          color: COLORS.body,
          fontSize: STATE4_TEXT.body,
          lineHeight: STATE4_TEXT.lineHeight,
          minWidth: 0,
          overflowWrap: "anywhere",
        }}
      >
        <strong
          style={{
            color: COLORS.assessmentStrong,
          }}
        >
          Scenario Goal:
        </strong>{" "}
        {previewScenarioDetails?.successOutcome ??
          "Resolve the customer issue."}
      </div>
    </>
  )}
</div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: isMobile ? "stretch" : "flex-end",
            gap: SPACE.sm,
            flexShrink: 0,
          }}
        >
          <div
  style={{
    padding: "6px 10px",
    border:
      mode === "practice"
        ? `1px solid ${COLORS.practiceStrong}`
        : mode === "investigation"
          ? `1px solid ${COLORS.primaryStrong}`
          : `1px solid ${COLORS.assessmentStrong}`,
    borderRadius: RADIUS.pill,
    color:
      mode === "practice"
        ? COLORS.practice
        : mode === "investigation"
          ? COLORS.primary
          : COLORS.assessment,
    background:
      mode === "practice"
        ? "rgba(34, 197, 94, 0.08)"
        : mode === "investigation"
          ? "rgba(109, 74, 255, 0.08)"
          : "rgba(96, 165, 250, 0.08)",
    fontSize: TEXT.label,
    fontWeight: 700,
  }}
>
  {mode === "practice"
    ? "Practice Mode"
    : mode === "investigation"
      ? "Investigation Mode"
      : "Assessment Mode"}
</div>

          {mode === "assessment" && (
            <button
              type="button"
              onClick={() => {
                setState((current) => ({
                  ...current,
                  mode: "practice",

                  ...(current.mode === "assessment" &&
                  current.executionState === "RUNNING"
                    ? {
                        assessmentIntegrity:
                          "converted_to_practice",
                      }
                    : {}),
                }));

                setProcedureHelpPinned(false);
                setShowMobileProcedureHelp(false);
                setScenarioValidationReport(null);
              }}
              style={{
                ...BUTTON.secondary,
                border: `1px solid ${COLORS.practiceStrong}`,
                color: COLORS.practice,
              }}
            >
              Switch to Practice
            </button>
          )}
        </div>
      </div>
    </section>
  )}

{state.executionState === "RUNNING" &&
  !(isMobile && showMobileProcedureHelp) && (
<section
  className="active-conversation-panel"
  style={{
    ...CARD.base,
    marginBottom: SPACE.md,
    padding: SPACE.md,
    textAlign: "left",
  }}
>
<div className="active-workspace-grid">
  <div className="active-conversation-column">
    <h3
      className="active-conversation-heading"
      style={{
        margin: `0 0 ${SPACE.md}`,
        color: COLORS.text,
        fontSize: STATE4_TEXT.section,
        lineHeight: 1.25,
      }}
    >
      Conversation
    </h3>
<div
  ref={conversationRef}
  className="active-conversation-log"
>
<div
  style={{
    whiteSpace: "pre-wrap",
    color: COLORS.body,
    fontSize: STATE4_TEXT.detail,
    lineHeight: STATE4_TEXT.lineHeight,
  }}
>
          {log.map((line, index) =>
            renderConversationItem(
            line,
            index,
            mode,
            annotationsVisible,
            handleAnnotationsVisibilityChange
          )
          )}
        </div>
      </div>
    </div>

<aside className="active-evidence-panel">
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: SPACE.sm,
      marginBottom: SPACE.md,
    }}
  >
    <div
      style={{
        color: COLORS.text,
        fontSize: STATE4_TEXT.section,
        lineHeight: 1.25,
        fontWeight: 700,
      }}
    >
      Evidence Gathered
    </div>

    {showProcedureHelp && (
      <button
        type="button"
title={
  mode === "assessment"
    ? "Procedure Help\nRequires switching to Practice Mode."
    : "Procedure Help\nAssisted procedures will be recorded on your scorecard."
}
aria-label="Procedure Help"
onClick={() => {
  if (mode === "assessment") {
    const confirmed = window.confirm(
      "Opening Procedure Help will convert this assessment to Practice Mode. Continue?"
    );

    if (!confirmed) {
      return;
    }

    setScenarioValidationReport(null);
  } else if (procedureHelpPinned) {
    setProcedureHelpPinned(false);
    setShowMobileProcedureHelp(false);
    return;
  }

  setState((current) => {
    const expectedProcedure =
      getCurrentExpectedProcedureLabel(current);

    return {
      ...current,
      ...(current.mode === "assessment"
        ? {
            mode: "practice",
            assessmentIntegrity: "converted_to_practice",
          }
        : {}),
      procedureHelpOpenedCount:
        current.procedureHelpOpenedCount + 1,
      procedureHelpUsedDuring: [
        ...new Set([
          ...current.procedureHelpUsedDuring,
          ...(expectedProcedure ? [expectedProcedure] : []),
        ]),
      ],
    };
  });

  setProcedureHelpPinned(true);
  setShowMobileProcedureHelp(isMobile);
}}
        style={{
          width: "30px",
          height: "30px",
          flex: "0 0 auto",
          display: "grid",
          placeItems: "center",
          padding: 0,
          border: `1px solid ${COLORS.practiceStrong}`,
          borderRadius: RADIUS.pill,
          background: procedureHelpOpen
            ? "rgba(34, 197, 94, 0.12)"
            : "transparent",
          color: COLORS.practice,
          fontFamily: "monospace",
          fontSize: TEXT.body,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        ?
      </button>
    )}
  </div>

<div className="active-evidence-content">
    {state.evidence.length === 0 ? (
      <div
        style={{
          color: COLORS.muted,
          fontSize: STATE4_TEXT.detail,
          lineHeight: STATE4_TEXT.lineHeight,
        }}
      >
        No meaningful evidence gathered yet.
      </div>
    ) : (
      <div
        style={{
          display: "grid",
          gap: SPACE.sm,
        }}
      >
        {state.evidence.map((evidence) => (
          <div
            key={evidence.id}
            style={{
              color: COLORS.body,
              fontSize: STATE4_TEXT.detail,
              lineHeight: STATE4_TEXT.lineHeight,
            }}
          >
            ✓ {evidence.text}
          </div>
        ))}
      </div>
    )}

    {procedureHelpOpen && !isMobile && (
      <div
        style={{
          marginTop: SPACE.md,
          padding: SPACE.md,
          border: `1px solid ${COLORS.border}`,
          borderRadius: RADIUS.button,
          background: COLORS.panelSoft,
          color: COLORS.body,
        }}
      >
        <div
          style={{
            marginBottom: SPACE.sm,
            fontWeight: "bold",
          }}
        >
          Accepted inputs for this step:
        </div>

        {parserAliasHelp.map((item) => (
          <div
            key={item.command}
            style={{ marginTop: SPACE.sm }}
          >
            <div style={{ fontWeight: "bold" }}>
              {item.label}
            </div>

            {item.aliases.map((alias) => (
              <div
                key={alias}
                style={{ marginLeft: "10px" }}
              >
                - {alias}
              </div>
            ))}
          </div>
        ))}
      </div>
    )}
  </div>
</aside>
    </div>
  </section>
)}

{state.executionState === "RUNNING" &&
  !(isMobile && showMobileProcedureHelp) && (
<section
  className="active-command-panel"
  style={{
    marginBottom: SPACE.sm,
    padding: SPACE.sm,
    textAlign: "left",
    border: `1px solid ${COLORS.successDark}`,
    borderRadius: RADIUS.card,
    background: "rgba(22, 101, 52, 0.08)",
  }}
>
<h3
  style={{
    margin: `0 0 ${SPACE.sm}`,
    color: COLORS.text,
    fontSize: STATE4_TEXT.body,
    lineHeight: 1.25,
    fontWeight: 700,
  }}
>
  Current Decision —{" "}
  {state.runLog.length === 0
    ? "What is your first troubleshooting step?"
    : "What’s your next step?"}
</h3>

<form
  onSubmit={(e) => {
    e.preventDefault();
    runCommand();
  }}
  style={{
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACE.sm,
  }}
>
  <input
    ref={commandInputRef}
    value={input}
    onChange={(e) => setInput(e.target.value)}
    placeholder="Enter your procedure..."
    enterKeyHint="send"
    aria-label="Enter your procedure"
    style={{
      flex: "1 1 180px",
      minWidth: 0,
      boxSizing: "border-box",
      fontFamily: "monospace",
      fontSize: isMobile ? "16px" : TEXT.detail,
      background: "transparent",
      color: COLORS.text,
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.button,
      padding: "6px 12px",
      minHeight: isMobile ? "44px" : "30px",
    }}
  />

  <span
    style={{
      color: COLORS.muted,
      fontSize: TEXT.label,
      whiteSpace: "nowrap",
    }}
  >
    {visibleCommands
      .filter((command) =>
        command === "quit" ||
        (command === "restart" && mode !== "assessment")
      )
      .join(" · ")}
  </span>
</form>

    </section>
)}
{state.executionState === "SCORECARD" && (
  <section
    style={{
      ...CARD.base,
      marginBottom: SPACE.md,
      padding: isMobile ? SPACE.md : SPACE.lg,
    }}
  >
    <h2
      style={{
        margin: `0 0 ${SPACE.md}`,
        color: COLORS.success,
        fontSize: STATE4_TEXT.title,
        lineHeight: 1.25,
      }}
    >
      Scenario Complete
    </h2>

    <div
      ref={conversationRef}
      style={{
        maxHeight: isMobile ? "none" : "420px",
        overflowY: isMobile ? "visible" : "auto",
        marginBottom: SPACE.lg,
        padding: SPACE.md,
        border: `1px solid ${COLORS.border}`,
        borderRadius: RADIUS.button,
        background: COLORS.panelSoft,
      }}
    >
      <div
        style={{
          whiteSpace: "pre-wrap",
          color: COLORS.body,
          fontSize: STATE4_TEXT.detail,
          lineHeight: STATE4_TEXT.lineHeight,
        }}
      >
        {log.map((line, index) =>
          renderConversationItem(
          line,
          index,
          mode,
          annotationsVisible,
          handleAnnotationsVisibilityChange
        )
        )}
      </div>
    </div>

    <button
      type="button"
      onClick={() => {
        const out = handleInput(state, "view_scorecard");

        setState(out.state);
        setProcedureHelpPinned(false);
        setShowMobileProcedureHelp(false);
      }}
      style={{
        ...BUTTON.primary,
        width: isMobile ? "100%" : "auto",
      }}
    >
      Go to Scorecard
    </button>
  </section>
)}
{state.executionState === "COMPLETED" && (
<section
  style={{
    ...CARD.base,
    marginBottom: SPACE.lg,
    padding: isMobile ? SPACE.lg : SPACE.xl,
  }}
>
<div
  style={{
    display: "grid",
    gridTemplateColumns: isMobile ? "1fr" : LAYOUT.completedHero,
    gap: isMobile ? SPACE.lg : SPACE.xl,
    alignItems: "center",
  }}
>
      <div>
        <div
  style={{
    color:
      state.result?.completion === "PASS"
        ? COLORS.success
        : COLORS.assessmentStrong,
    fontSize: TEXT.hero,
    fontWeight: 700,
    lineHeight: 1,
    marginBottom: SPACE.sm,
  }}
>
  {state.result?.completion === "PASS"
  ? state.procedureHelpOpenedCount > 0
    ? "Assisted Completion PASS"
    : "Independent PASS"
  : state.result?.completion ?? "—"}
</div>

<div
  style={{
    color: COLORS.body,
    marginBottom: SPACE.md,
  }}
>
  {state.result?.completion === "PASS"
    ? "You completed the scenario successfully."
    : "You completed the scenario, but did not pass."}
</div>

<div
  style={{
    display: "inline-block",
    padding: "10px 16px",
    border: `1px solid ${COLORS.border}`,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
  }}
>
  Scenario:&nbsp;
{activeScenarioId
  ? getScenarioLabel(activeScenarioId)
  : "Completed Scenario"}
{" — "}
{activeScenarioId
  ? getScenarioTypeDisplayLabel(activeScenarioId)
  : "Standard"}
</div>
      </div>

<div
  style={{
    borderLeft: isMobile ? "none" : `1px solid ${COLORS.border}`,
    borderTop: isMobile ? `1px solid ${COLORS.border}` : "none",
    paddingLeft: isMobile ? 0 : SPACE.xl,
    paddingTop: isMobile ? SPACE.lg : 0,
  }}
>
        <h3
          style={{
            marginTop: 0,
            color: COLORS.text,
          }}
        >
          Scorecard
        </h3>

<div style={{ marginTop: SPACE.lg, color: COLORS.body }}>
  <strong>Original Mode:</strong>{" "}
  {reportMeasurements.assessmentIntegrity === "converted_to_practice"
    ? "Assessment"
    : mode === "practice"
      ? "Practice"
      : mode === "investigation"
        ? "Investigation"
        : "Assessment"}
</div>

<div style={{ marginTop: SPACE.md, color: COLORS.body }}>
  <strong>Final Mode:</strong>{" "}
  {mode === "practice"
    ? "Practice"
    : mode === "investigation"
      ? "Investigation"
      : "Assessment"}
</div>

<div style={{ marginTop: SPACE.md, color: COLORS.body }}>
  <strong>Session Status:</strong>{" "}
  {reportMeasurements.assessmentIntegrity === "converted_to_practice"
    ? "Converted"
    : "Unchanged"}
</div>
      </div>
    </div>
  </section>
)}
{state.executionState === "COMPLETED" && (
  <div>
<div
  style={{
    display: "grid",
    gridTemplateColumns: isMobile ? "1fr" : LAYOUT.completedSummaryCards,
    gap: SPACE.md,
    marginBottom: SPACE.md,
  }}
>
      <section
        style={{
  ...CARD.base,
  padding: SPACE.md,
}}
      >
        <div
  style={{
    color: COLORS.muted,
    fontSize: TEXT.label,
    fontWeight: 700,
  }}
>
          Score
        </div>

        <div
          style={{
            marginTop: "10px",
            color: "#f5f7fb",
            fontSize: TEXT.title,
            fontWeight: 700,
          }}
        >
          {state.result?.totalScore ?? 0}/10
        </div>
      </section>

      <section
        style={{
  ...CARD.base,
  padding: SPACE.md,
}}
      >
        <div
  style={{
    color: COLORS.muted,
    fontSize: TEXT.label,
    fontWeight: 700,
  }}
>
          Evidence
        </div>

        <div
  style={{
    marginTop: "10px",
    color: COLORS.body,
    fontSize: TEXT.detail,
  }}
>
          See below for details.
        </div>
      </section>

      <section
        style={{
  ...CARD.base,
  padding: SPACE.md,
}}
      >
        <div
  style={{
    color: COLORS.muted,
    fontSize: TEXT.label,
    fontWeight: 700,
  }}
>
          Assistance
        </div>

<div
  style={{
    marginTop: "10px",
    color: COLORS.body,
    fontSize: TEXT.detail,
  }}
>
{`Procedures Assisted: ${reportMeasurements.assistanceCount}`}
</div>
      </section>
    </div>

<section
  style={{
    ...CARD.base,
    marginBottom: SPACE.md,
    padding: isMobile ? SPACE.md : SPACE.lg,
  }}
>
  <h3
    style={{
      marginTop: 0,
      color: COLORS.text,
      fontSize: TEXT.section,
    }}
  >
    Mistake Summary
  </h3>

  <div
    style={{
      color: COLORS.body,
      fontSize: TEXT.detail,
      lineHeight: 1.7,
    }}
  >
    <div>
      <strong>Denied Attempts:</strong> {reportDetails.deniedAttempts.length}
    </div>

    {reportDetails.deniedAttempts.length > 0 ? (
      reportDetails.deniedAttempts.map((event) => (
        <div key={`${event.timestamp}-${event.command}`}>
          - {formatRunLogEvent(event)}
  {" "}
  ({getMistakeLabel(event)})
        </div>
      ))
    ) : (
      <div>None recorded.</div>
    )}

    <div style={{ marginTop: SPACE.md }}>
      <strong>Unknown Commands:</strong> {reportDetails.unknownCommands.length}
    </div>

    {reportDetails.unknownCommands.length > 0 ? (
      reportDetails.unknownCommands.map((event) => (
        <div key={`${event.timestamp}-${event.command}`}>
          - {formatRunLogEvent(event)}
  {" "}
  ({getMistakeLabel(event)})
        </div>
      ))
    ) : (
      <div>None recorded.</div>
    )}

  </div>
</section>

<section
  style={{
    ...CARD.base,
    marginBottom: SPACE.md,
    padding: isMobile ? SPACE.md : SPACE.lg,
  }}
>
  <h3
    style={{
      marginTop: 0,
      color: COLORS.text,
      fontSize: TEXT.section,
    }}
  >
    Summary
  </h3>

  <div
    style={{
      color: COLORS.body,
      fontSize: TEXT.detail,
      lineHeight: 1.7,
    }}
  >
    <div>
      <strong>Procedure Help Used During</strong>
    </div>

    {state.procedureHelpUsedDuring.length > 0 ? (
      state.procedureHelpUsedDuring.map((procedure) => (
        <div key={procedure}>
          - {procedure}
        </div>
      ))
    ) : (
      <div>None recorded.</div>
    )}
  </div>
</section>

<section
  style={{
    display: "flex",
    flexDirection: "row",
    gap: "12px",
    padding: isMobile ? SPACE.md : "18px",
    border: "1px solid #2a2a2a",
    borderRadius: "12px",
    background: "rgba(255,255,255,0.03)",
  }}
>
      <button
        type="button"
        onClick={() => {
          const scenarioCommand = previewScenarioDetails?.selectCommand;

          if (!scenarioCommand) return;

          const out = handleInput(state, "restart");

          if (
            out.decision.kind === "ALLOW" &&
            out.state.attempt !== null &&
            out.state.scenario !== null
          ) {
            if (state.attempt !== null) {
              trackAttemptRetry(state.attempt.id);
            }

            trackAttemptStart(
              out.state.attempt.id,
              out.state.scenario,
              out.state.mode
            );

            setAttemptStartedAt(new Date().toISOString());
          }

          setState(out.state);
          setLog(buildLogBlock(out.message || ""));
          setProcedureHelpPinned(false);
          setShowMobileProcedureHelp(false);
        }}
          style={BUTTON.secondary}
      >
        Retry Scenario
      </button>

      <button
  type="button"
  onClick={() => {
    if (
      activePlaylistRun !== null &&
      activePlaylistRun.status === "running"
    ) {
      abandonPlaylistRun();
    }

    const out = handleInput(state, "quit");

    setState(out.state);
    setLog([]);
    setShowSelector(false);
    setOpenScenarioTypeId(null);
    setOpenBranchId(null);
    setProcedureHelpPinned(false);
    setShowMobileProcedureHelp(false);
  }}
  style={BUTTON.secondary}
>
  Return Home
</button>
    </section>
    <section
  style={{
    ...CARD.base,
    marginTop: SPACE.md,
    padding: SPACE.md,
  }}
>
  <div
    style={{
      marginBottom: SPACE.sm,
      color: COLORS.text,
      fontSize: TEXT.detail,
      fontWeight: 700,
    }}
  >
    Debug Console
  </div>

  <pre
    style={{
      marginTop: SPACE.md,
      minHeight: "160px",
      maxHeight: "360px",
      overflow: "auto",
      padding: SPACE.md,
      color: COLORS.body,
      fontSize: TEXT.label,
      fontFamily: "monospace",
      whiteSpace: "pre-wrap",
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.button,
      background: COLORS.panelSoft,
    }}
  >
    {scoringOutput}
  </pre>
</section>
  </div>
)}
    <div
  style={{
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    marginBottom: "12px",
  }}
>
  <div style={{ flex: 1 }}>
    
  </div>

    </div>

        </>
      )}

  </div>
);
}