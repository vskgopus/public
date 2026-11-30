/* DO-178C: extra questions (d13 onward). Format and rules: see the header of questions.js. APPEND ONLY.
 * Summaries only, never RTCA text. No objective counts or TQL tables: learners must check the primary documents. */
window.QUIZ_ADD("do178c", [
  ["Which failure-condition classification corresponds to software Level A in DO-178C?",
   null,
   [
     "Catastrophic, the failure condition assigned to Level A",
     "Hazardous, a failure condition one step less severe than Level A",
     "Major, a failure condition with a significant effect on safety",
     "Minor, a failure condition with only a slight effect"
   ],
   "Level A = catastrophic, B = hazardous, C = major, D = minor, E = no safety effect. The classification comes from the system safety assessment (for example ARP4761 methods), not from the software team."],
  ["What is the 'no safety effect' level of DO-178C and what does it require from the DO-178C objectives?",
   null,
   [
     "Level E: no objectives apply, but the safety assessment must justify it",
     "Level E: only plans and statement coverage apply, with no independent verification",
     "Level E: all Level D objectives apply, because airborne software is never exempt",
     "Level E: only the PSAC and SAS are required, and the authority must approve them"
   ],
   "Software whose failure has no effect on safety is outside the DO-178C objectives, but that conclusion must come from the system safety assessment and be agreed with the authority."],
  ["Which document set describes the DO-178C software life cycle processes at the planning stage, as agreed with the certification authority?",
   null,
   [
     "The PSAC with the development, verification, CM and QA plans and standards",
     "The SAS with the test results, coverage reports and problem report summary",
     "The source code baseline with the design comments and review records so far",
     "The equipment user manual with the installation and maintenance instructions"
   ],
   "The plans and standards define how the objectives will be met, and the PSAC is the main document for agreement with the authority. Changes in approach later need an update and renewed agreement."],
  ["What does the Software Accomplishment Summary (SAS) provide?",
   null,
   [
     "A final summary of how the plans were followed and the objectives met",
     "A first design overview that the authority approves before coding starts",
     "A table of every requirement with the test case that covers it",
     "A record of the tool licences and compiler versions that were used"
   ],
   "The SAS is the final compliance statement and overview of the evidence, together with the Software Configuration Index that identifies the exact items delivered."],
  ["What is the role of the Software Configuration Index (SCI)?",
   null,
   [
     "It identifies the delivered configuration so the baseline can be reproduced",
     "It lists the requirements allocated to the software and their status",
     "It stores the test scripts and the expected results for each test",
     "It records the qualification status of every tool in the project"
   ],
   "Exact identification is essential for later changes, investigation and re-use. Configuration management controls what goes into the baseline and how changes are recorded."],
  ["What is the difference between a high-level requirement and a low-level requirement in DO-178C?",
   null,
   [
     "High-level requirements say what the software does; low-level ones allow coding",
     "They are one document under two names, split only for review convenience",
     "Low-level requirements describe the target hardware, high-level ones the software",
     "High-level requirements are written by testers to define the test cases"
   ],
   "The decomposition chain is system requirements to software high-level requirements to software architecture and low-level requirements to source code. Each step is traceable and verified by review and test."],
  ["What is a derived requirement?",
   null,
   [
     "A requirement with no parent that development adds and reports to safety assessment",
     "A requirement copied unchanged from a referenced standard into the project baseline",
     "A test case that development adds from the code to reach a coverage target",
     "A requirement the customer withdrew that remains in the baseline until the next review"
   ],
   "Derived requirements (for example the choice of a filter rate or a design detail) can affect safety, so they are reported to the system process. Such items must not remain unknown to the safety assessment."],
  ["Why is bi-directional traceability between requirements, code and tests required?",
   null,
   [
     "It shows requirements are implemented and tested, and exposes extra code or tests",
     "It reduces the number of lines of code and test cases that must be reviewed",
     "It lets the compiler optimise the traced functions without changing coverage",
     "It removes the need for separate reviews of design data and source code"
   ],
   "Forward traceability shows coverage of requirements. Backward traceability shows no unneeded code or tests. Both directions support impact analysis for changes."],
  ["Which statement about verification independence is correct for DO-178C?",
   null,
   [
     "At higher levels, someone other than the author must verify some items",
     "Independence is never required, because reviews are always peer reviews",
     "Independence means the verifier must work for a separate company or authority",
     "Independence applies to test execution only and never to reviews or analyses"
   ],
   "Independence is defined as the verifier not being the author of the item verified (tools can help achieve it). The applicable objectives are marked in Annex A, which should be checked for the level concerned."],
  ["What is the purpose of software quality assurance (SQA) in DO-178C?",
   null,
   [
     "To give confidence that plans are followed, independently of development",
     "To write the code and low-level requirements, then hand them to testers",
     "To design the target hardware and the interfaces between the software and it",
     "To replace verification testing with audits of the process records"
   ],
   "SQA audits process conformance, reviews data and takes part in the transition criteria checks. It has authority to report issues and is independent of the development organisation."],
  ["What does configuration management control in DO-178C?",
   null,
   [
     "Identification, baselines, change control and problem reporting",
     "Only the compiler options and linker settings used in the build",
     "Only the target hardware and its part numbers and drawings",
     "Only the contract between customer and supplier and its change history"
   ],
   "It covers all life cycle data. Control categories determine how rigorously an item is controlled (for example changes to some items need formal change control and problem reporting). Check the control categories in the standard."],
  ["A problem report is raised after the software baseline was released. Which activity is needed?",
   null,
   [
     "Assess it, change under control, analyse impact, repeat affected verification",
     "Fix it in the field and record the change at the next scheduled release",
     "Close it as soon as a workaround is documented and the customer accepts it",
     "Defer it to the next project and fix it together with the other changes"
   ],
   "Problem reporting links to change control and re-verification. Open problem reports at delivery are listed in the SAS with their assessment."],
  ["Which review checks that low-level requirements are consistent with the high-level requirements and the architecture?",
   null,
   [
     "A review of low-level requirements for consistency and traceability",
     "A static analysis run that reports coding standard violations in the source",
     "A power-up self-test of the target hardware and memory devices",
     "A metrics report of code size and complexity for each module"
   ],
   "DO-178C lists reviews of each development data item with these criteria (compliance with the higher level, accuracy, consistency, verifiability, conformance to standards, traceability, algorithm accuracy and compatibility with the target)."],
  ["What does 'compatibility with the target computer' mean in a requirements review?",
   null,
   [
     "The design can be met within the hardware's timing, memory and I/O",
     "The developer is allowed to use the computer for the project",
     "The source code compiles on any computer in the project",
     "The display of the computer is large enough to show the requirements"
   ],
   "Checks include memory, throughput, interrupt and I/O behaviour and the use of hardware features, which links to the stack, WCET and resource-usage analyses."],
  ["What is the purpose of robustness test cases in DO-178C requirements-based testing?",
   null,
   [
     "To show correct response to abnormal inputs the requirements specify",
     "To exercise normal behaviour across the full nominal range and its boundaries",
     "To measure the worst-case execution time of each function under load",
     "To check conformance of the code to the coding standard and its deviations"
   ],
   "Normal-range and robustness cases both derive from the requirements. Robustness requirements must exist (for example the response to invalid data) so that the test has an expected result."],
  ["What is the relationship between requirements-based testing and structural coverage?",
   null,
   [
     "Tests come from requirements; coverage analysis then exposes gaps",
     "Structural coverage replaces requirements-based testing at Level A",
     "Coverage can be measured without running any tests",
     "The two activities are unrelated, so their evidence is kept apart"
   ],
   "Structural coverage is a check on the completeness of requirements-based testing, not a test design method. Tests added only to reach coverage with no requirement behind them do not fulfil the objective."],
  ["What is 'data coupling analysis'?",
   null,
   [
     "An analysis that one component's use of another's data is correct",
     "A count of the data bytes that each component places in the memory map",
     "A measurement of the bus load that each component causes on the target",
     "A check that every global variable has a single writer in the source"
   ],
   "Data and control coupling analyses check that components interact only as designed and that the test cases exercise those interactions. They address interface errors between separately verified components."],
  ["What is 'control coupling' in the context of DO-178C analysis?",
   null,
   [
     "How one component influences another's execution, and that tests exercised it",
     "The electrical coupling between two parts of the target hardware",
     "A type of recursive call chain that returns to the same function",
     "A scheduler setting that links the priorities of two tasks together"
   ],
   "Analysis covers the set of calls and execution paths between components and checks that the requirements-based tests exercised them. The analysis approach is agreed in the plans."],
  ["Why is it a problem if a test passes yet the corresponding requirement is not traced to the test?",
   null,
   [
     "The evidence does not show which requirement the test covers",
     "It is not a problem, since a passing test is enough evidence",
     "The test then runs more slowly than the other tests",
     "The compiler warns about it during the build"
   ],
   "Traceability from tests to requirements is a verification objective. Without it, coverage of requirements cannot be claimed and the test's purpose is unclear."],
  ["Which of the following is a valid reason to update the PSAC during a project?",
   null,
   [
     "A change in level, tools, architecture or means of compliance",
     "A new engineer joins the team and needs access to the project data",
     "The weekly meeting schedule or the team's reporting lines change",
     "A coding standard comment is reworded without any change to its rules"
   ],
   "Plans are living documents when the approach changes, and the authority must agree to significant changes. Changes should be controlled and recorded."],
  ["What is the purpose of the stages of involvement (SOI) reviews that some authorities use?",
   null,
   [
     "Checkpoints where the authority reviews progress and the evidence so far",
     "Reviews where the authority approves the source code line by line",
     "Reviews where the applicant signs off the hardware design with the supplier",
     "Reviews held only after delivery to confirm the final SAS and SCI"
   ],
   "Staged reviews let the authority check that the process is followed and evidence is produced as planned. The scheme and names differ between authorities, so confirm them in the project's certification plan."]
]);
window.QUIZ_ADD("do178c", [
  ["Which DO-178C companion document addresses tool qualification?",
   null,
   [
     "DO-330, Software Tool Qualification Considerations",
     "DO-254, for complex electronic hardware",
     "ARP4761, for safety assessment methods",
     "DO-297, for integrated modular avionics"
   ],
   "DO-330 is the tool qualification document. DO-254 concerns complex electronic hardware, ARP4761 safety assessment methods, and DO-297 integrated modular avionics guidance. Verify the current revisions."],
  ["Which supplement addresses model-based development and verification?",
   null,
   [
     "DO-331",
     "DO-332",
     "DO-333",
     "DO-330"
   ],
   "DO-331 covers model-based development, DO-332 object-oriented technology and related techniques, DO-333 formal methods, and DO-330 tool qualification. A project that uses a supplement must say so in the PSAC. Verify the identifiers against the current documents."],
  ["What can formal methods (per the formal-methods supplement) potentially replace or reduce?",
   null,
   [
     "Some review and test activities, if the analysis is sound and agreed",
     "All requirements work, because formal proofs need no requirements",
     "Configuration management, because proofs are not versioned",
     "Quality assurance, because proofs are checked by tools"
   ],
   "Formal analysis can give evidence for verification objectives, such as showing that code complies with requirements for all inputs. Its soundness and the tool's qualification are part of the argument."],
  ["What is 'dead code' in DO-178C terms, and what is the usual handling?",
   null,
   [
     "Code that cannot execute or has no requirement; remove or justify it",
     "Code that is present on purpose but disabled in this configuration",
     "Code that exists only in the test harness and is excluded from the product",
     "Code that runs only during start-up and is never reached afterwards"
   ],
   "Dead code is a defect in design or implementation. Where it cannot be removed, the analysis must show it is harmless. Do not confuse it with deactivated code, which is intentionally present but not used in a configuration."],
  ["What is 'deactivated code'?",
   null,
   [
     "Code present but not meant to run in a configuration",
     "Code deleted from the repository after the last baseline",
     "Code that fails its tests and is excluded from the build",
     "Code that has been left behind in comments"
   ],
   "Deactivated code must be controlled so it cannot be activated unintentionally, and the activation conditions are verified where the code is used in other configurations."],
  ["What is 'parameter data item' (PDI) verification about?",
   null,
   [
     "Verifying data that changes behaviour without changing the executable",
     "Verifying the compiler and linker that build the executable image",
     "Counting the parameters of each function against the coding standard",
     "Verifying the pin assignments and wiring of the target hardware"
   ],
   "A parameter data item file can change behaviour, so its content and its integration with the executable must be verified. Changes to it are controlled like changes to software."],
  ["A project reuses software from an earlier product (previously developed software). What is a typical requirement?",
   null,
   [
     "A gap analysis against the objectives, agreed in the PSAC",
     "Nothing is needed, because the earlier project was certified",
     "A rewrite of everything without any analysis",
     "A change of the version number in the file header"
   ],
   "Reuse depends on how the earlier evidence matches the objectives and the new context (hardware, level, environment). Service history can support the argument but requires authority agreement."],
  ["What is 'service history' used for in certification credit for software?",
   null,
   [
     "Supplementary evidence from operation, if the authority accepts it",
     "A guarantee that no verification is needed for the reused software",
     "A customer satisfaction record that replaces the problem reports",
     "A substitute for the software requirements of the reused product"
   ],
   "Claiming credit needs relevant, well-documented, problem-reported data from similar use. It is a negotiated area, so agree it early."],
  ["In a multicore project, which activity does DO-178C-related guidance (for example CAST-32A / AMC 20-193) put emphasis on?",
   null,
   [
     "Mitigating interference on shared resources and verifying timing",
     "Raising the clock rate on each core to hide the timing problems",
     "Ignoring shared resources, since each core runs its own code alone",
     "Removing the requirements that depend on timing from the baseline"
   ],
   "Shared caches, memory controllers and buses make execution times depend on other cores. The guidance asks for planning, interference analysis, verification and resource-usage evidence. Check which document applies to your authority and its current revision."],
  ["What does 'robust partitioning' mean?",
   null,
   [
     "Components in different partitions cannot affect each other",
     "Partitions share memory freely so that they can cooperate",
     "A single large partition runs all functions under one scheduler",
     "A partition whose software is verified to a higher level than the others"
   ],
   "The claim is that a partition's faults cannot propagate. It is the basis for assigning different software levels to partitions, and needs supporting evidence for the platform or kernel."],
  ["Why must structural coverage analysis be performed on the final, delivered configuration (or an equivalent shown by analysis)?",
   null,
   [
     "Optimisation, conditional builds and instrumentation change the structure",
     "Coverage depends only on the source, so any build configuration will do",
     "The compiler licence requires the analysis to be done on the final build",
     "The debugger can only attach to the final build of the delivered image"
   ],
   "Coverage evidence must apply to the code that flies. If instrumented builds differ from the product, an argument for equivalence is needed, including the effect of instrumentation on timing and behaviour."],
  ["A coverage tool instruments the source to record decisions. What is a concern for certification?",
   null,
   [
     "Instrumentation can change timing, size and behaviour",
     "Nothing, because instrumentation is always harmless",
     "The tool improves the performance of the code under test",
     "It removes the need for requirements-based tests"
   ],
   "The tool is a verification tool whose output could fail to detect errors (a coverage gap). Evaluate its criteria for qualification and the equivalence of the instrumented and delivered code."],
  ["At Level A, for what reason might object code coverage analysis be needed in addition to source coverage?",
   null,
   [
     "When object code is not directly traceable to the source",
     "Never, because source coverage is always enough",
     "Because object code is easier for reviewers to read",
     "Because the tool licence requires object-level analysis"
   ],
   "DO-178C asks for extra verification at Level A if the object code is not directly traceable to source statements. Projects often compile with limited optimisation or analyse the object code for those constructs."],
  ["What is 'requirements coverage' as distinct from 'structural coverage'?",
   null,
   [
     "Requirements coverage shows requirements tested; structural shows code run",
     "Requirements coverage is measured on the source, structural on the object code",
     "Requirements coverage measures the lines of code executed by the test suite",
     "Structural coverage measures the share of requirements that have a passing test"
   ],
   "Both are needed. Complete structural coverage does not prove all requirements were verified, and complete requirements coverage does not prove the code contains nothing else."],
  ["Which statement describes MC/DC independence of a condition?",
   null,
   [
     "Changing only that condition, others fixed or masked, flips the outcome",
     "Changing that condition alone must leave the decision outcome unchanged",
     "Changing every condition at once must change the decision outcome",
     "The condition takes both values in tests whatever the decision outcome is"
   ],
   "The independence pair demonstrates that the condition affects the outcome. See the Coverage & MC/DC module for how to find pairs and minimal sets."],
  ["Why can statement coverage of 100 % still leave an important defect untested?",
   null,
   [
     "A decision with no else path can be run in one direction only",
     "Statement coverage already requires both outcomes of every decision",
     "Statement coverage ignores statements inside loops and function bodies",
     "Statement coverage also requires every condition to take both values"
   ],
   "Statement coverage does not require both outcomes of decisions. That is why Level A and B require stronger criteria. Defects in the untested outcome, such as a missing action, remain hidden."],
  ["What is the purpose of 'software life cycle environment' controls in DO-178C?",
   null,
   [
     "To control compiler, linker and test setup so builds are reproducible",
     "To restrict who may access the project network and the build servers",
     "To define the temperature and vibration limits of the equipment",
     "To record the staff training and the skills matrix of the project"
   ],
   "A reproducible environment is evidence. The environment configuration is recorded (for example in an environment configuration index) and controlled."],
  ["How should compiler optimisation settings be treated in a DO-178C project?",
   null,
   [
     "As controlled configuration data, justified and used consistently",
     "As settings the developers may change freely until the final delivery",
     "As an internal detail, since only the source code is delivered",
     "As per-file choices the team may vary, with no record of them needed"
   ],
   "Different options change the object code, timing and coverage. Fix the options early, record them, and use the same ones in the verified build."],
  ["When is a software change considered 'minor' enough that re-verification may be reduced?",
   null,
   [
     "Only after impact analysis shows which items are affected",
     "When the edit is a single line, because its effect is local",
     "When the change is made by the developer who wrote the code",
     "Never, because every change repeats all of the verification"
   ],
   "A one-line change can affect timing, data flow or interfaces, so impact analysis is required. Regression selection must be justified, and the baseline updated."],
  ["What is the typical content of a Software Verification Plan (SVP)?",
   null,
   [
     "Verification organisation, methods, independence and environment",
     "The source code, the build scripts and the compile options used",
     "The test results, the coverage figures and the problem reports",
     "The project schedule, the cost estimate and the staffing plan"
   ],
   "The SVP defines how verification will be done and recorded. Procedures and cases then implement it, and results record the evidence."],
  ["Which of these is an appropriate way to treat an anomaly found in tool output used for verification?",
   null,
   [
     "Record a problem report, assess earlier results, correct under control",
     "Accept it if the tool still gives the right answer for most tests",
     "Discard the earlier results that used the tool and continue unchanged",
     "Note it in the tool's manual and continue with the same configuration"
   ],
   "A tool error can invalidate earlier evidence, so assess which results used the affected function. Re-run if needed and keep the record."]
]);
window.QUIZ_ADD("do178c", [
  ["Which document describes the system-level development assurance process that feeds the software level and requirements?",
   null,
   [
     "SAE ARP4754A on system development (verify the revision)",
     "MISRA C, the coding guidelines for the C language",
     "IEEE 754, the floating-point arithmetic standard",
     "ISO 8601, the date and time notation standard"
   ],
   "ARP4754A covers system development, including allocation of requirements and development assurance levels to hardware and software. ARP4761 provides the safety assessment methods. Verify the current revisions."],
  ["What does a Functional Hazard Assessment (FHA) produce?",
   null,
   [
     "Failure conditions with their severity, which drive assurance levels",
     "The allocation of system requirements to hardware and software items",
     "A fault tree showing how component failures combine into hazards",
     "A common-cause analysis of the shared resources in the system"
   ],
   "The FHA is an early safety assessment activity that identifies failure conditions and classifies their effects. Later analyses (preliminary system safety assessment, system safety assessment) check the architecture and the design against these."],
  ["How can system architecture reduce the software level needed for a component?",
   null,
   [
     "By independent mitigation, such as a monitor, agreed with the authority",
     "By reclassifying the component to a lower level in the software plans",
     "By adding more tests to the component until coverage is complete",
     "By making the component smaller than a set number of lines of code"
   ],
   "Level allocation follows failure-condition mitigation arguments with independence between the items. The argument is a system-level one, not a software decision, and needs authority agreement."],
  ["A function with a catastrophic failure condition is implemented by two identical software copies on two cores running the same code. Which is the main limitation of this as a mitigation?",
   null,
   [
     "A systematic fault is common to both copies of the software",
     "The outputs of two copies cannot be compared reliably in flight",
     "Identical copies cannot detect a random hardware fault in either core",
     "Two cores double the worst-case execution time of the function"
   ],
   "Replication protects against random hardware faults, not common-mode software defects. Dissimilar software or an independent monitor addresses systematic errors, at a cost, and must still be justified."],
  ["What is the difference between a random hardware fault and a systematic software fault, for assurance purposes?",
   null,
   [
     "Random faults have failure rates; systematic ones are controlled by process",
     "Software faults are random, so their rates are measured in flight testing",
     "Hardware faults are systematic, so only process controls apply to them",
     "Both kinds are handled by the same numerical failure-rate budget"
   ],
   "DO-178C assigns confidence in the absence of systematic errors through process objectives. It does not use a numerical failure rate for software, which is why a level is a rigour level, not a probability."],
  ["Which statement about software 'levels' and failure probability is correct?",
   null,
   [
     "The level sets the rigour of the objectives, not a failure rate",
     "Level A requires a measured software failure rate set by the authority",
     "Level D allows failure rates to be estimated from flight-hour statistics",
     "Levels apply to the hardware and the system, but not to the software"
   ],
   "Assessing software failure by probability is not considered practical, so the process is the means of assurance. Numerical probabilities apply at system level, based on the failure condition severity."],
  ["What is a typical reason to run structural coverage analysis on the target hardware rather than only on a host simulator?",
   null,
   [
     "To show the delivered object code behaves as tested on the target",
     "Simulators cannot run requirements-based tests, so a target is always needed",
     "Host builds use the same compiler, so only the target adds memory limits",
     "Target coverage is cheaper than host coverage, so it is preferred"
   ],
   "Differences between host and target (compiler, library, word size, interrupts, timing) can change behaviour. If host tests are used, the equivalence needs justification, and some objectives require target testing."],
  ["What is 'hardware/software integration testing'?",
   null,
   [
     "Testing the software on the target with its interfaces and timing",
     "Testing the source code on a development PC with simulated I/O only",
     "Testing the compiler's output against the language standard rules",
     "Testing the wording of the requirements for clarity and verifiability"
   ],
   "These tests expose problems such as incorrect hardware assumptions and interface timing errors, and check the use of the target's resources. They are usually derived from the software and system requirements."],
  ["Why are stack usage and memory margin analyses part of certification evidence?",
   null,
   [
     "Overflow gives unpredictable behaviour, so maximum use must be shown",
     "Memory use is covered by the tests, so no separate analysis is needed",
     "They are required only for software with a graphical interface",
     "They are needed only to size the memory parts for the bill of materials"
   ],
   "These resource analyses support the objective that the software is compatible with the target. Methods include static analysis and stress tests with high-water marks."],
  ["What is the typical purpose of a coding standard in a DO-178C project?",
   null,
   [
     "To restrict the language to analysable, reviewable constructs",
     "To make the code longer and more readable for new staff",
     "To keep all of the code together in one source file",
     "To raise the compile time so that errors show up sooner"
   ],
   "The coding standard is a plan item. Compliance is checked as part of source code verification and its deviations are recorded and justified."],
  ["Which approach to compiler warnings and static analysis results is typical for Level A software?",
   null,
   [
     "Eliminate them, or justify each remaining one in a reviewed record",
     "Ignore all warnings once the code behaves correctly in tests",
     "Turn warnings off in the final build to match the flight build",
     "Delete the analysis logs after the first review is complete"
   ],
   "Findings are evidence. A dispositioned list shows that each message was considered, and that tools support the review objectives, subject to tool qualification if they replace a review."],
  ["Why should source code reviews check for 'unintended function' beyond the requirements?",
   null,
   [
     "Extra code can create a hazard or hide a defect",
     "Shorter code is always safer, whatever it does",
     "Comments in the code must be removed before review",
     "Fewer variables always make each function safer"
   ],
   "Traceability backward from code to requirements shows unrequested behaviour. Such code needs a requirement (possibly derived) or removal."],
  ["What does 'transition criteria' mean in the software life cycle?",
   null,
   [
     "Conditions that must be met before moving to the next stage",
     "The review hours allocated to each stage under the project schedule",
     "The cost and schedule limits that trigger a change request",
     "The criteria for moving the equipment from lab to flight test"
   ],
   "Transition criteria make process entry and exit conditions explicit, for example requirements reviewed and baselined before design starts. SQA checks compliance with them."],
  ["A requirement says 'The software shall limit the output to a range of 0 to 100'. Which test cases are necessary?",
   null,
   [
     "Inside the range, at the boundaries, just outside, and invalid values",
     "One mid-range and one out-of-range value are enough to show compliance",
     "Only the boundary values 0 and 100, since they are the hardest cases",
     "Only values outside the range, since in-range cases are covered elsewhere"
   ],
   "Requirements-based tests use equivalence classes and boundary values, with robustness cases for out-of-range inputs. The expected results come from the requirement."],
  ["What is the key risk of testing that is based on the code (white-box) instead of the requirements?",
   null,
   [
     "Tests show only what the code does, so requirement gaps go undetected",
     "Such tests need an instrumented build that cannot run on the target",
     "Such tests cannot reach the interrupt handlers of the target",
     "Such tests always show the code is correct, so reviews can be skipped"
   ],
   "DO-178C requires tests to be derived from requirements. Structural analysis then checks completeness. Tests that come only from the code confirm the code, including its mistakes."],
  ["What is the purpose of reviewing test cases, procedures and results?",
   null,
   [
     "To show the tests are correct and complete for the requirements",
     "To reduce the number of test cases needed in the verification phase",
     "To make sure the test harness code meets the coding standard",
     "To allow test data to be changed without configuration control"
   ],
   "A faulty test can hide a defect. Reviews of the verification data check that the tests are valid, traceable, and that the results meet expected outcomes with failures dispositioned."],
  ["What does a 'compliance matrix' (or similar mapping) typically show in a certification submission?",
   null,
   [
     "How each objective is met, with references to the evidence",
     "The names of the staff who worked on each objective",
     "The price of the software and its licence terms",
     "The compile commands that were used for each file"
   ],
   "A mapping from objectives to evidence helps both the applicant and the authority check completeness. The data items listed in the SAS support it."],
  ["Which type of change requires going back to the authority according to the agreed plans?",
   null,
   [
     "A significant change to an agreed item, such as level or architecture",
     "Any change under change control, whatever its size or impact",
     "Any change to a requirement, even a clarification without effect",
     "Any problem report that is raised, before it has been assessed"
   ],
   "The PSAC is an agreement. Changes that alter what was agreed need renewed agreement, while internal edits under change control normally do not."],
  ["What is 'field-loadable software' and why is it a certification concern?",
   null,
   [
     "Software loadable in service, so identity and integrity are controlled",
     "Software that is loaded only at the factory, so it needs no part number",
     "Software stored in ROM that cannot change, so it needs no integrity check",
     "Software that is loaded in service but exempt from change control"
   ],
   "Part numbering, integrity checks (CRC or signature), and compatibility checks protect against incorrect configuration. Field loading is also covered by guidance on loading processes, which should be checked for the application."],
  ["Why are the software part number and version required to change when the software baseline changes?",
   null,
   [
     "So the delivered configuration is uniquely identified and traceable",
     "For marketing reasons, so that customers can see new releases",
     "So the loader can check the executable fits the memory device",
     "Because the compiler refuses to link two builds with the same string"
   ],
   "Unique identification supports configuration control, problem reporting and investigation. The SCI ties the identifier to the exact items."],
  ["Which statement about security and DO-178C is most accurate?",
   null,
   [
     "DO-178C covers safety; security has separate guidance such as DO-326A",
     "DO-178C covers safety and security together through its Level A objectives",
     "Security applies only to ground systems, so airborne software is exempt",
     "Security is handled only by the coding standard rules in the plans"
   ],
   "Security risk assessment can create requirements for the software, which then follow the DO-178C process. Check which security guidance your authority expects."]
]);
window.QUIZ_ADD("do178c", [
  ["Which objective applies to software at Level C in terms of structural coverage?",
   null,
   [
     "Statement coverage, with no decision or MC/DC requirement",
     "MC/DC, as at Level A, but with independence not required",
     "Decision coverage only, the same criterion as at Level B",
     "No structural coverage, but data and control coupling analysis only"
   ],
   "Level C needs statement coverage, Level B adds decision coverage, and Level A adds MC/DC. Level D has no structural coverage objective, and Level E has no DO-178C objectives."],
  ["A tool is used to automatically compare test results with expected values. A defect in the tool could cause a failing test to be reported as passing, and the tool's results replace manual checking. What is the qualification consideration?",
   null,
   [
     "It could miss errors and replaces other verification, so qualify it",
     "None, because verification tools are never part of the airborne software",
     "Only tools whose output goes into the airborne software need qualification",
     "It needs qualification only if the tool vendor offers a certification kit"
   ],
   "Verification tools that could fail to detect errors and replace other verification need qualification. Which rigour (tool qualification level) applies follows DO-330 and the software level, so check the standard rather than guess."],
  ["Which statement about test environment differences from the target is most accurate?",
   null,
   [
     "They must be identified and justified so results apply to the target",
     "Differences are acceptable if the same compiler is used on host and target",
     "All tests must run on the target, since simulators are never acceptable",
     "Differences matter only for timing tests, never for functional results"
   ],
   "Simulators and emulators are acceptable if their fidelity is justified. The environment is part of the verification plan, and some objectives need target-based tests."],
  ["What is the purpose of the 'Software Requirements Data' review in DO-178C?",
   null,
   [
     "To check requirements are accurate, verifiable, consistent and traceable",
     "To check that the source code implements each requirement in order",
     "To check the requirements against the target hardware's data sheet only",
     "To check that the requirements document follows the company template"
   ],
   "Poor requirements are the most common root cause of later problems. Reviews should involve system, software and test engineers, and include safety viewpoints."],
  ["Why is testability of requirements important?",
   null,
   [
     "An unverifiable requirement cannot show compliance",
     "Testable requirements shorten the requirements document",
     "Testability is only a matter of style",
     "Testable requirements make the code run faster"
   ],
   "Words such as 'fast' or 'adequate' lack acceptance criteria. Each requirement needs a verification method and expected result."],
  ["What does 'accuracy and consistency' of source code against low-level requirements imply during review?",
   null,
   [
     "The code implements what is specified, including types and ranges",
     "The code is as short as possible, with no repeated expressions",
     "The code uses only static allocation and no local variables at all",
     "The code has a comment on every line that links to the requirement"
   ],
   "Code review compares the implementation with the low-level requirement and the architecture, checking details such as rounding, units and boundary handling."],
  ["Which fault is MOST likely to be found by decision coverage but missed by statement coverage?",
   null,
   [
     "A missing else action that statement coverage never forces",
     "A wrong constant in an assignment on a statement that is always run",
     "A dereference of a null pointer inside the first branch of an if",
     "An uninitialised variable read in a statement on every path"
   ],
   "A one-sided `if` can reach 100 % statement coverage by exercising only the true case. Decision coverage requires the false outcome as well, which exposes the missing handling."],
  ["Which is a reason why MC/DC is required at Level A even though it needs more tests than decision coverage?",
   null,
   [
     "It shows each condition affects the decision, exposing operator errors",
     "It needs fewer tests than decision coverage for any decision",
     "It tests every combination of conditions, so no combination is missed",
     "It detects compiler errors in the generated object code by itself"
   ],
   "Decision coverage can be met without showing that each condition matters. MC/DC needs about N + 1 tests for N conditions in the simple cases, so it scales far better than testing all combinations."],
  ["What is the main idea of 'masking' MC/DC compared with unique-cause MC/DC?",
   null,
   [
     "Other conditions may change in the pair if logic masks their effect",
     "Masked conditions need no tests, because they cannot be evaluated",
     "Only one pair is needed per decision, whatever the number of conditions",
     "It applies only to conditions that use bitwise instead of logical operators"
   ],
   "Unique-cause changes only one condition between the pair. Masking allows others to change if they cannot affect the result. See the MC/DC module and verify the accepted interpretation with the authority."],
  ["Which of the following best describes the relationship between DO-178C and DO-254?",
   null,
   [
     "DO-178C is for airborne software and DO-254 for complex hardware",
     "They are the same document, published under two numbers",
     "DO-254 is for compilers and tools, and DO-178C is for hardware",
     "DO-178C is only for hardware, and DO-254 is for software"
   ],
   "Projects with programmable logic follow DO-254 for the hardware design, and DO-178C for the software running on it. The system process allocates the requirements and levels."],
  ["What is IMA (integrated modular avionics) and which guidance addresses it?",
   null,
   [
     "Functions share computing resources in partitions, guided by DO-297",
     "Triplex dissimilar lanes that vote on each output, guided by ARP4761",
     "A federated architecture with one box per function, guided by DO-254",
     "A hardware self-test run at power-up on each module, guided by DO-160"
   ],
   "IMA supports incremental acceptance of platform and applications, with the module's robust partitioning being the key feature. DO-297 describes roles and tasks for these systems."],
  ["Why should the software architecture document its use of interrupts and shared data?",
   null,
   [
     "They affect timing, coupling and partitioning, so they need analysis",
     "Interrupts belong to the hardware, so the software design leaves them out",
     "Interrupts add no timing cost because the hardware handles them",
     "Shared data is safe in handlers once the variables are volatile"
   ],
   "Architecture data supports the data and control coupling analysis, the WCET analysis and the review of concurrency hazards."],
  ["What is the safest way to deal with an unused (not required) function found in a library linked into Level A software?",
   null,
   [
     "Remove it, or show it is deactivated and cannot execute",
     "Leave it, because libraries are exempt from coverage",
     "Mark it as unused in a comment and leave the build unchanged",
     "Test it with random inputs until its statements are covered"
   ],
   "Unreachable library code is either excluded or justified by analysis. Library functions that are used also need evidence that they behave as required."],
  ["Which statement about the C standard library in Level A software is most accurate?",
   null,
   [
     "Functions used are part of the software and need verification evidence",
     "The library is exempt from verification, since the vendor tested it",
     "All library functions are covered by the compiler qualification",
     "Only the I/O functions of the library must be verified, not the maths"
   ],
   "Library code is object code in the delivered software. The project must either verify it or obtain credible evidence, and many projects write small, tested replacements."],
  ["Why do certification projects often define a language subset for C (for example derived from MISRA C)?",
   null,
   [
     "To avoid undefined behaviour and make code analysable",
     "To make the code run slower and so more safely",
     "To avoid writing the design documentation for the code",
     "To reduce the number of requirements that must be reviewed"
   ],
   "A subset reduces the risk from language pitfalls and supports static analysis. DO-178C does not mandate one, but requires the standards chosen in the plans to be followed."],
  ["What is meant by 'initialisation and reset behaviour' requirements?",
   null,
   [
     "They define output and data state after power-up and reset",
     "The order in which the boot loader prints its start-up messages",
     "The PLL clock settings and flash wait states chosen at power-up",
     "The manufacturing test sequence that is run once in the factory"
   ],
   "Start-up is a high-risk phase. Requirements should define safe output states, built-in tests, and what happens on a repeated reset."],
  ["What is a built-in test (BIT) used for in airborne equipment?",
   null,
   [
     "To detect faults at start-up or in operation, with verified claims",
     "To test the build tools each time the software is compiled",
     "To record the flight data for later maintenance analysis only",
     "To check the aircraft wiring and connectors during maintenance only"
   ],
   "BIT contributes to safety by detecting latent faults. Its detection coverage and false-alarm behaviour are specified, and those claims are verified (for example by fault injection)."],
  ["Why can software fault-injection tests be valuable for demonstrating robustness?",
   null,
   [
     "They force rare error conditions to show fault handling works",
     "They show only that the software crashes when stressed hard enough",
     "They replace robustness requirements, since faults are chosen freely",
     "They give coverage credit without any requirements-based tests"
   ],
   "Error-handling code is often uncovered by normal tests. Injected faults (corrupted data, failed calls, timeouts) exercise it, which supports both robustness verification and structural coverage."],
  ["A requirement is changed late. What is the minimum a project must do?",
   null,
   [
     "Update affected data under control and repeat the affected verification",
     "Update the requirement and its tests, and leave the design as it was",
     "Update the code and tests, then record the change in the SCI only",
     "Restart verification from scratch, since any change voids all results"
   ],
   "Traceability data makes the impact analysis possible. All items linked to the requirement need review, and the evidence set must again be consistent."],
  ["Which of these artifacts would an authority expect to see as evidence of structural coverage analysis?",
   null,
   [
     "Coverage reports tied to the verified build, with each gap resolved",
     "A summary percentage from the tool, signed by the project manager",
     "A developer's statement of confidence that the tests are thorough",
     "The tool's user manual and its vendor datasheet with the claimed accuracy"
   ],
   "Percentages alone are not enough: each gap needs a disposition. The configuration of the build, tests and tools used must be recorded so the result can be reproduced."],
  ["What is an 'open problem report' at the time of software delivery, and how is it handled?",
   null,
   [
     "A known unresolved problem, assessed and listed in the SAS",
     "A report that is closed at delivery without any assessment",
     "A change request for new features, listed in the SCI only",
     "A minor problem that may be omitted from delivery records"
   ],
   "Unresolved issues should be understood, justified and visible. A hidden open problem in a certified baseline is a serious process failure."],
  ["Which of the following is part of the 'certification liaison process'?",
   null,
   [
     "Agreement with the authority on plans, evidence and deviations",
     "Agreement with the customer on price, schedule and warranty terms",
     "Agreement with suppliers on tool licences and support contracts",
     "Agreement among developers on the coding standard and naming rules"
   ],
   "Liaison covers the early agreement on the PSAC, the staged reviews, and the resolution of issues until the compliance finding. It continues through changes after certification."],
  ["A project plans to certify new software and says that the tests 'will be written after the code is complete and will aim for 100 % MC/DC'. What is the main weakness of this plan?",
   null,
   [
     "Tests should derive from requirements; coverage-first only confirms code",
     "MC/DC cannot be measured on code that was written before the tests",
     "Tests written after the code are not allowed in any DO-178C project",
     "100 % MC/DC is not achievable, since some conditions can never vary"
   ],
   "Coverage measures the thoroughness of requirements-based tests. Writing tests to reach coverage reveals gaps but cannot show that the code implements the requirements."]
]);
window.QUIZ_ADD("do178c", [
  ["A reviewer finds that a requirement has no corresponding test but the code for it achieves 100 % MC/DC from other tests. Is the verification complete?",
   null,
   [
     "No: its requirements-based testing is missing despite the coverage",
     "Yes, because 100 % MC/DC shows all the requirements are implemented",
     "Yes, if the other tests trace to the requirements around this one",
     "Yes, if a code review finds no defect in that requirement's code"
   ],
   "Structural coverage and requirements coverage are separate objectives. Code can be executed by tests for other requirements without showing that this requirement's behaviour is correct."],
  ["What should be done when a requirements-based test fails and the cause is a defect in the test procedure, not in the software?",
   null,
   [
     "Record it, correct the procedure under control, review and repeat",
     "Discard the failed result and report only the successful rerun",
     "Change the expected result to match the observed software output",
     "Ignore it, since the software itself was not at fault in the test"
   ],
   "Failures, even in tests, are part of the evidence trail. Changing expected results to fit the output without analysis would destroy the independence of the test from the code."]
]);
