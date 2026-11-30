/* Communication Protocols: extra questions (p13 onward). Format and rules: see the header of questions.js. APPEND ONLY.
 * Avionics bus details (ARINC 429/664, MIL-STD-1553) are summaries: learners must check the current standards. */
window.QUIZ_ADD("comm", [
  ["On a classic CAN bus, what decides which of two nodes wins arbitration when both start transmitting at the same time?",
   null,
   [
     "The lower identifier wins, because a dominant 0 overrides a recessive 1",
     "The higher identifier wins, because the larger numeric value takes priority on the wire",
     "The node with the longer payload wins, since it keeps the bus busy longer",
     "The node that started first wins, using a timestamp inside the frame"
   ],
   "CAN uses non-destructive bitwise arbitration on the identifier, with dominant = 0. A node that sends a recessive bit but reads a dominant one has lost and becomes a receiver without corrupting the winner's frame. So identifier assignment sets message priority."],
  ["Who acknowledges a correctly received classic CAN frame?",
   null,
   [
     "Every correct receiver drives a dominant bit in the ACK slot",
     "Only the receiver with the lowest identifier replies in the ACK slot",
     "The transmitter itself sets the ACK slot dominant after its own CRC check",
     "No node does, because CAN signals only failures, through error frames"
   ],
   "The ACK slot is sent recessive by the transmitter and set dominant by any receiver that received the frame without error. The transmitter learns only that at least one node received it, not that all did. Applications that need end-to-end confirmation add their own protocol."],
  ["Why does CAN use bit stuffing?",
   null,
   [
     "A bit of opposite polarity follows five equal bits, so edges exist for synchronising",
     "It compresses runs of identical data bytes so that frames become shorter on the wire",
     "It scrambles the payload bits so the spectrum is flat and emissions are reduced",
     "It lengthens the identifier field, which allows a larger number of messages"
   ],
   "CAN is NRZ coded, so long runs of identical bits have no edges. Stuffing guarantees an edge at least every six bit times, at the cost of a variable frame length (which matters for worst-case timing)."],
  ["What is a typical termination for a high-speed CAN bus?",
   null,
   [
     "120 ohm at both ends of the trunk, measuring about 60 ohm across the pair",
     "A single 120 ohm resistor at the middle of the bus, equally far from both ends",
     "No termination, since the transceivers already match the cable impedance",
     "A 120 ohm resistor at every node, whatever its position on the bus"
   ],
   "Terminating both ends matches the cable impedance and avoids reflections. Terminating every node reduces the load resistance below the transceiver limits. Long stubs also cause reflections, so keep them short."],
  ["What are the main differences between CAN FD and classic CAN?",
   null,
   [
     "Up to 64 data bytes per frame, with a faster bit rate in the data phase",
     "A different physical layer, fibre only, with the same frame format",
     "Arbitration is removed, so nodes send at fixed times in a schedule",
     "The payload is limited to 4 bytes to save bandwidth on the bus"
   ],
   "CAN FD (flexible data rate) keeps the arbitration phase at the nominal rate, then optionally speeds up the data phase. It needs transceivers and controllers that support it, and mixing classic-only nodes on an FD bus causes error frames."],
  ["In CAN bit timing, what does the sampling point define?",
   null,
   [
     "The point in the bit time at which the receiver reads the bus level",
     "The idle time that the bus keeps between two consecutive frames",
     "The number of identifier bits that the arbitration phase compares",
     "The voltage level at which the transceiver switches to the dominant state"
   ],
   "A later sampling point (a high percentage of the bit time) helps with long buses but reduces the margin for re-synchronisation. Values are set per network by agreement and by the controller's segment settings. Check the transceiver and bus-length limits."],
  ["After a CAN node goes bus-off, what is needed before it can transmit again in a standard controller?",
   null,
   [
     "A recovery sequence of recessive bits, or a restart chosen by software",
     "Nothing, because the controller resets its error counters and resumes after one frame",
     "A new identifier that the network manager assigns before the node may transmit",
     "A hardware replacement of the transceiver, since bus-off is permanent"
   ],
   "Bus-off isolates a node that has too many transmit errors. The recovery time and policy (immediately, delayed, or latched) belong in the requirements, because an immediate automatic restart can make a persistent fault disturb the bus again."],
  ["Which CAN node state can still transmit, but must wait an extra suspend time and sends passive error flags?",
   null,
   [
     "Error passive: it sends recessive error flags and waits a suspend time",
     "Error active: it sends dominant error flags that destroy the frame, then retries",
     "Bus-off: it keeps transmitting but only after a 128-frame back-off interval",
     "Listen-only: it sends frames but never drives the dominant ACK bit"
   ],
   "A node becomes error passive when its error counters reach 128. It can still communicate but signals errors with recessive flags that do not disturb the bus, and must wait an extra delay after its own transmissions. Above 255 on the transmit counter it goes bus-off."],
  ["What is the purpose of CAN acceptance filters and masks in the controller?",
   null,
   [
     "They let the hardware accept only the identifiers that the node needs",
     "They change the bit rate of the bus to suit the accepted identifiers",
     "They authenticate the sender of each frame before it is stored in the mailbox",
     "They reorder accepted frames by priority before the CPU reads them"
   ],
   "Filters compare received identifiers against configured values and masks. A filter that is too wide still passes frames the software must discard, and one that is too narrow loses needed data. Filter configuration is part of the interface design and should be verified."],
  ["A CAN message set is analysed with response-time analysis. Which input is essential?",
   null,
   [
     "Period, stuffed length, priority, and blocking by one lower-priority frame",
     "Only the average bus load, measured over several seconds of normal traffic",
     "The cable length, connector count and the transceiver propagation delay",
     "The interrupt latency of the CPU on the receiving node, in cycles"
   ],
   "CAN is non-pre-emptive: a frame in progress cannot be interrupted, so each message may be blocked by one longer lower-priority frame. Average utilisation hides worst-case delays, and the analysis must include errors and retransmissions if required."],
  ["Which statement about RS-485 is correct?",
   null,
   [
     "A differential multi-drop layer with termination and a defined idle level",
     "A single-ended point-to-point link limited to a few metres of cable",
     "A link with built-in bitwise arbitration and priorities, like CAN",
     "A complete protocol that includes the message format and addressing"
   ],
   "RS-485 specifies only the electrical layer. The protocol (for example Modbus RTU) defines framing and who talks when. Transmit-enable direction control and turn-around timing must be handled in software or by the UART hardware."],
  ["In an RS-485 half-duplex link, why can the last byte of a message be corrupted if the transmitter is disabled right after writing the last byte to the UART data register?",
   null,
   [
     "The last byte may still be shifting out; wait for transmission complete",
     "The UART cannot send a last byte once the data register has emptied",
     "The transceiver turn-around delay always truncates the final stop bit",
     "The driver-enable pin is inverted, so the bus is released one bit late"
   ],
   "A 'transmit data register empty' flag means the buffer is free, not that the byte has left the shift register. Use the transmission-complete flag (or a hardware direction-control feature) before switching to receive."],
  ["What does a bias network on an RS-485 bus do?",
   null,
   [
     "It forces a known idle level on the pair when no driver is active",
     "It raises the maximum baud rate the link can support over long cables",
     "It replaces the line termination resistors at both ends of the bus",
     "It supplies power to the remote nodes over the same signal pair"
   ],
   "With all drivers off, the differential voltage floats. Pull-up and pull-down resistors (at one point on the bus) keep the line in the idle state. Where the transceiver has fail-safe biasing built in, check the datasheet."],
  ["Which statement describes the LIN bus?",
   null,
   [
     "A single-wire bus where the master's schedule table sends each frame header",
     "A high-speed multi-master bus where nodes win access by arbitration",
     "A time-triggered dual-channel bus designed for brake-by-wire systems",
     "A wireless protocol for body electronics inside the vehicle cabin"
   ],
   "LIN uses one master that sends frame headers, and the selected slave responds. Timing is deterministic by design but slow (about 20 kbit/s at most in typical use), so it is used for body electronics rather than for fast control loops."],
  ["Which statement about the ARINC 429 word format is correct?",
   null,
   [
     "32 bits: 8-bit label, SDI, data, SSM and an odd parity bit",
     "64 bits per word, protected by a CRC over the label and data",
     "16 bits per word, of which the last is an even parity bit over the rest",
     "A variable-length packet that starts with a length and a header CRC"
   ],
   "Bits 1–8 are the label (an octal identifier of the parameter), bits 9–10 the source/destination identifier, then data, the sign/status matrix, and bit 32 for odd parity. Check the current ARINC 429 specification for details such as the bit ordering."],
  ["What is the meaning of the Sign/Status Matrix (SSM) in an ARINC 429 word?",
   null,
   [
     "It conveys the validity or status of the data in the word",
     "It carries the label that identifies the parameter being sent",
     "It holds the checksum of the data bits in the same word",
     "It selects the speed class that the receivers expect on the bus"
   ],
   "Receivers use the SSM to decide whether the data can be used. A system design must define what happens for each SSM state (hold last value, use a default, raise a fault), and tests should cover them."],
  ["What is the data rate specified for ARINC 429?",
   null,
   [
     "Low speed about 12 to 14.5 kbit/s, high speed about 100 kbit/s (verify)",
     "A single fixed rate of 1 Mbit/s, shared by every ARINC 429 bus",
     "Two rates, about 1.2 and 10 Mbit/s, chosen per receiver by a switch",
     "A single rate of 9.6 kbit/s, the same as a basic serial line"
   ],
   "ARINC 429 defines a high-speed and a low-speed rate. I recommend verifying the exact figures in the current specification before using them in a design or document."],
  ["In MIL-STD-1553B, what does a Remote Terminal (RT) do?",
   null,
   [
     "It answers Bus Controller commands and cannot start a transfer itself",
     "It schedules and controls all transfers that take place on the bus, as a master",
     "It passively records all bus traffic and never answers any command",
     "It routes messages between the redundant buses, acting as a bridge"
   ],
   "The Bus Controller initiates every transfer. Remote Terminals respond with a status word and data, and a Bus Monitor only records. This command/response scheme gives deterministic timing and a single point of control."],
  ["How is redundancy usually provided in MIL-STD-1553B systems?",
   null,
   [
     "Two independent buses (A and B), with switch-over after a failed transfer",
     "A triplicated bus where a voter in each terminal picks the majority word",
     "Optical back-up links between the remote terminals, used on a timeout",
     "Time-triggered replicas that run on the same bus in separate slots"
   ],
   "Dual-redundant bus architecture is typical, and the BC retries on the alternate bus according to its rules. A design must specify retry and bus-switching behaviour, and the fault handling must be tested."],
  ["What is an AFDX 'virtual link' (VL)?",
   null,
   [
     "A one-way logical channel with reserved bandwidth and maximum frame size",
     "A two-way session that negotiates bandwidth with the switch",
     "A physical cable segment that connects an end system to a switch port",
     "A TCP connection that retransmits any frame lost between end systems"
   ],
   "Virtual links give each flow a bounded bandwidth, so the worst-case latency can be computed. Switches police the flows. Critical data flows use dedicated VLs, which is the basis for deterministic behaviour."],
  ["Why does AFDX send each frame on two redundant networks (A and B)?",
   null,
   [
     "The receiver uses the first valid copy, so one network can fail",
     "It doubles the data rate that each virtual link can carry across both networks",
     "It encrypts the data by splitting each frame between the two networks",
     "It lets the switches share the load, so each one runs cooler"
   ],
   "End systems send duplicate frames on both networks. The receiver's redundancy management uses the sequence number to remove duplicates and select the first valid frame. Integrity checking and fault reporting complete the function."],
  ["Which property does TCP lack that makes it unsuitable for hard real-time avionics control traffic?",
   null,
   [
     "Bounded latency, because retransmission and congestion control vary the delay",
     "Reliable delivery of all bytes, even over a lossy network link",
     "Port numbers that separate the applications running on one node",
     "Routing across several networks through IP addressing, end to end"
   ],
   "TCP gives reliability by retransmission, which introduces unbounded delay in the presence of loss. Real-time systems use bounded-latency mechanisms (such as AFDX virtual links or time-triggered protocols) and handle loss at the application level."]
]);
window.QUIZ_ADD("comm", [
  ["What is end-to-end (E2E) protection in a safety-related communication?",
   null,
   [
     "Extra data (CRC, counter, data ID) that the receiver checks end to end",
     "A shielded, higher-grade cable between the two communicating endpoints",
     "A larger payload in every message, so that more data is covered",
     "Encryption of the physical layer, which stops any tampering or loss"
   ],
   "E2E checks run at the application endpoints, so they also cover faults in gateways, drivers and buffers that lower-level CRCs cannot see. The receiver must define the reaction to each detected fault (discard, use the last good value, enter a degraded mode)."],
  ["A message includes an alive counter that increments with each transmission. What failure does it detect that a CRC alone does not?",
   null,
   [
     "A stale or repeated message, whose old CRC is still valid",
     "A single bit flip in the payload, which the CRC would also catch",
     "A wrong sample point between the sender and the receiver nodes",
     "A missing ground connection that distorts the levels on the bus"
   ],
   "The CRC verifies content, not freshness. A frozen sender can transmit valid frames with unchanging data. The counter lets the receiver see that the sequence has not advanced, and a timeout detects loss entirely."],
  ["For a safety message, which detection is NOT provided by a CRC over the payload alone?",
   null,
   [
     "Detection of the wrong sender or the wrong order of messages",
     "Detection of random bit errors in the covered bytes",
     "Detection of burst errors no longer than the CRC polynomial width",
     "Detection of a corrupted payload byte anywhere in the covered data"
   ],
   "A payload CRC detects corruption within the protected bytes. Sender identity, order, repetition and timeliness need other elements, such as a data ID inside the CRC calculation, a sequence counter and a timeout."],
  ["Which statement about checksums versus CRCs is correct?",
   null,
   [
     "A good CRC detects every burst up to its width, unlike a plain sum",
     "An additive checksum detects every case of swapped bytes in a message",
     "A CRC cannot detect single-bit errors, only bursts longer than its width",
     "A CRC corrects any single-bit error that it finds in the message"
   ],
   "A simple sum cannot detect swapped bytes, and it is weak against several compensating errors. A good CRC polynomial gives stronger, mathematically analysable detection. Both only detect errors, and correction needs an error-correcting code."],
  ["What does the Hamming distance of a code describe?",
   null,
   [
     "The minimum count of differing bits between any two valid code words",
     "The total number of bits in the longest valid code word of the set",
     "The maximum cable length over which a word can still be decoded",
     "The ratio between the data bits and the check bits in each word"
   ],
   "A distance of d detects up to d − 1 bit errors and corrects up to ⌊(d − 1)/2⌋. Protocol designers choose CRC polynomials by their Hamming distance for the given message length."],
  ["Which framing method lets a receiver resynchronise on a byte stream after losing data, using a delimiter that cannot appear in the payload?",
   null,
   [
     "Byte stuffing or COBS/SLIP-style encoding, so the delimiter stays unique",
     "Fixed-length frames sent back to back with no marker between them",
     "A length field at the start, trusted without any further delimiter",
     "Changing the baud rate between frames, so the receiver sees each gap"
   ],
   "A length field alone cannot resynchronise after a corrupted length. Delimiters with escaping (SLIP, HDLC-style) or COBS make frame boundaries recoverable. The framing code needs robustness tests with corrupted and truncated input."],
  ["A receiver parses a length-prefixed message. What is the most important check before using the length?",
   null,
   [
     "That it fits the buffer and the count of bytes actually received",
     "That the length is a multiple of the CPU word size, to keep access aligned",
     "That the length field is stored in the same type as the checksum",
     "That the length is written to a log before the payload is parsed"
   ],
   "An unchecked length lets a malformed or malicious message cause buffer overflows or over-reads. Bounds checks are standard for all external input, and robustness tests (zero, maximum, maximum + 1, truncated frames) should cover them."],
  ["What does a timeout supervise in a request/response protocol?",
   null,
   [
     "That a response arrives in time, or a defined error action follows",
     "That the CRC of the response is correct before it is passed on",
     "That the baud rate of the link stays within its tolerance band",
     "That the sender's clock stays synchronised with the receiver"
   ],
   "Without a timeout, a lost response blocks the requester. The timeout value follows from the worst-case latency analysis, and the number of retries and their effect on the timing are part of the design."],
  ["A sender retries a message three times after a timeout. What problem must the protocol handle at the receiver?",
   null,
   [
     "Duplicates, since only the acknowledgement may have been lost",
     "None, because a retried message always replaces the original one",
     "The receiver must reset its parser after the third retry arrives",
     "The sender must double the timeout on every retry or the link locks"
   ],
   "Retransmission gives at-least-once delivery. If the command is not idempotent (for example 'increment') a duplicate gives the wrong effect. Sequence numbers or transaction IDs let the receiver detect repetition."],
  ["What is the effect of network byte order (big-endian) conventions on a little-endian MCU?",
   null,
   [
     "Convert multi-byte fields explicitly, with shifts or `ntohl`-style calls",
     "No conversion is needed, because the compiler swaps bytes on every cast",
     "The MCU switches to big-endian automatically while handling network data",
     "Only the 8-bit fields are affected, since they carry the control bits"
   ],
   "Casting a byte buffer to a `uint32_t *` uses the host byte order and can be misaligned. Explicit field-by-field serialisation with defined endianness is portable and verifiable."],
  ["Which statement about Ethernet frames is correct?",
   null,
   [
     "Up to 1500 bytes of payload plus a 32-bit frame check sequence",
     "At most 8 bytes of payload in each frame, plus a 15-bit CRC",
     "No error detection in the frame, which is left to the upper layers",
     "Always exactly 64 bytes of payload, padded with zeros when shorter"
   ],
   "Ethernet has a 32-bit FCS. Frames shorter than the minimum (64 bytes including headers and FCS) are padded. Jumbo frames are an extension that must be supported by every device on the path."],
  ["Why is UDP often chosen over TCP for periodic sensor data in a real-time system?",
   null,
   [
     "No retransmission delay: a lost sample is replaced by the next one",
     "UDP guarantees delivery of every datagram, by retransmitting after a timeout",
     "UDP guarantees ordering of all datagrams, using sequence numbers",
     "UDP encrypts the payload by default, which avoids a handshake"
   ],
   "For periodic data, an old retransmitted value is worse than a new one. UDP shifts reliability decisions to the application, which can use sequence numbers, validity flags and timeouts."],
  ["What is the effect of a Modbus RTU master sending a request and getting no answer?",
   null,
   [
     "It waits for a timeout, then retries the request or reports an error",
     "The master assumes the slave accepted the request and moves on",
     "The master receives a broadcast acknowledgement from slaves",
     "The master must switch to a backup bus after a single missed answer"
   ],
   "Modbus is master/slave. Broadcast requests are not answered at all. RTU frame ends are detected by silent intervals and a 16-bit CRC. Check the current Modbus specification for the timing details."],
  ["Which SPI configuration issue most often causes every received byte to be shifted by one bit?",
   null,
   [
     "A mismatch of clock phase or polarity between master and slave",
     "A mismatch of the stop-bit setting between the two devices",
     "A mismatch of the parity setting between the two devices",
     "A mismatch of the message identifiers used by the two devices"
   ],
   "The slave samples on a different edge from the one on which the master drives data, so values appear shifted. Read the slave's timing diagram and set CPOL/CPHA accordingly."],
  ["What is a typical cause of an SPI slave that returns garbage only when several slaves are connected?",
   null,
   [
     "A deselected slave not releasing MISO, or a chip-select glitch",
     "The clock is too fast for the trace length, so edges are lost",
     "The slaves use different SPI word sizes, which shifts every frame",
     "The master's DMA channel is shared, so the slaves swap their data"
   ],
   "Bus contention or a chip-select that toggles during a transaction gives corrupted data. Check the chip-select hold and setup times and the slave's MISO tri-state behaviour."],
  ["In I2C, how does a master recognise that the slave has acknowledged a byte?",
   null,
   [
     "The slave pulls SDA low for the ninth clock pulse of the byte",
     "The slave holds SCL low until the master sends the next byte",
     "The slave sends a CRC byte after the data, which the master checks",
     "The slave toggles SDA once between the eighth and ninth clock pulses"
   ],
   "After each 8 bits, the receiver pulls SDA low (ACK) on the ninth clock. A high level (NACK) means no acknowledgement. Masters must handle NACK as a defined error and not just continue."],
  ["Which condition ends an I2C transaction and releases the bus?",
   null,
   [
     "A STOP condition: SDA rising while SCL is high",
     "A START condition: SDA falling while SCL is high",
     "SCL held low for longer than the bus timeout period",
     "Two NACK bits in a row, from the addressed slave"
   ],
   "START is SDA falling while SCL is high, and STOP is SDA rising while SCL is high. A repeated START lets the master change direction without releasing the bus, which keeps other masters out."],
  ["Which I2C feature allows more than one master on the bus?",
   null,
   [
     "Arbitration: a master that sends 1 but sees 0 on SDA loses",
     "Clock stretching, where a slave holds SCL low until it is ready",
     "A repeated START that lets one master keep the bus between transfers",
     "A 10-bit slave address sent in the first two bytes of the frame"
   ],
   "I2C is multi-master capable through wired-AND arbitration of the data line (with clock synchronisation). Many controllers do not implement it, and software must handle 'arbitration lost' when it can occur."],
  ["For time-triggered protocols such as TTEthernet, TTP or the FlexRay static segment, what is the key property?",
   null,
   [
     "Transmission in predefined slots taken from a global schedule",
     "Nodes compete for the bus, and the one with the best priority wins",
     "Lost messages are retransmitted automatically by the sender node",
     "No clock synchronisation is needed, since every node uses a local slot"
   ],
   "A shared global time and a fixed schedule remove arbitration jitter. The cost is the need for clock synchronisation and a carefully engineered schedule."],
  ["When two sensors on different buses must be fused, why is a common time base important?",
   null,
   [
     "Clocks drift and have offsets, so fused data may describe different instants",
     "It is not important for sensor fusion, since values are fused anyway",
     "It lengthens the identifier that each frame carries, giving more priorities",
     "It reduces the number of stuff bits that each frame needs on the bus"
   ],
   "Fusing values from different instants adds an error proportional to the rate of change and the time skew. Use synchronised time (for example a distributed clock protocol) or timestamp at the hardware capture."],
  ["What is a 'babbling idiot' failure in a communication system, and what is the classic mitigation?",
   null,
   [
     "A node sends too much or at the wrong time; a guardian gates its driver",
     "A node that receives too slowly and drops frames; a larger FIFO helps",
     "A node that stays silent after a reset; a watchdog restarts the bus",
     "A node that sends the wrong identifier; a gateway filters the frames"
   ],
   "A faulty node that transmits uncontrolled can take down a shared bus. Time-triggered networks use a bus guardian that only opens the driver in its own slot, and CAN systems, whose error confinement does not stop a node that sends valid frames, rely on a bus guardian, separate buses for critical traffic and independent diagnostics."]
]);
window.QUIZ_ADD("comm", [
  ["What does the ISO-TP (ISO 15765-2) transport layer do on a CAN bus?",
   null,
   [
     "It splits long messages into frames and adds flow control",
     "It raises the CAN bit rate while a long message is being sent",
     "It replaces bus arbitration while a long message is in progress",
     "It encrypts and authenticates each frame that it sends"
   ],
   "Classic CAN carries 8 data bytes per frame, so diagnostic services and large transfers use a segmentation layer. The receiver controls the sender's pace with flow-control frames (block size and separation time). Check the standard for the exact frame formats and timing parameters."],
  ["What is a gateway's main risk to end-to-end timing and integrity when it forwards frames between two networks?",
   null,
   [
     "Added delay and jitter, possible loss, and corruption that CRCs miss",
     "Only a fixed delay, since gateways forward frames at wire speed",
     "It slows the faster network down to the speed of the slower one",
     "It removes the need for end-to-end timeouts, as each hop acknowledges"
   ],
   "Each hop adds buffering and processing delay. A frame can also be corrupted in the gateway's memory after the first network's CRC check and before the second CRC is computed, so application-level protection is needed."],
  ["Bus load on a 500 kbit/s CAN bus is calculated from message periods and frame lengths. Which input is often forgotten and makes the estimate too low?",
   null,
   [
     "Stuff bits in the worst case, and the inter-frame space",
     "The cable length, which sets the maximum usable bit rate",
     "The CPU load of the receiving nodes while they filter frames",
     "The number of identifiers that the acceptance filters let through"
   ],
   "Nominal frame lengths understate the real time on the bus. A conservative analysis uses the worst-case stuffed length and the inter-frame space. A load target (for example below a certain percentage) is a design rule that should be justified."],
  ["On a UART link, what does hardware flow control with RTS/CTS do?",
   null,
   [
     "The receiver tells the sender to pause when its buffer nearly fills",
     "The receiver adds a parity bit to each byte before returning it",
     "The receiver renegotiates the baud rate with the sender on errors",
     "The receiver appends a CRC to each frame that the sender returns"
   ],
   "RTS/CTS prevents data loss when the receiver cannot keep up. The assertion threshold must leave room for bytes already in flight. Software flow control (XON/XOFF) uses in-band characters and is less reliable for binary data."],
  ["A UART receives variable-length frames and the firmware wants one interrupt per frame, not per byte. Which hardware feature helps?",
   null,
   [
     "Idle-line detection with DMA, firing after one quiet frame time",
     "A higher baud rate, so that each frame ends sooner and fewer interrupts occur",
     "A parity bit on every received byte, checked by the hardware",
     "A bigger receive FIFO, which still interrupts for every byte received"
   ],
   "The idle interrupt marks the end of a burst, and DMA stores the bytes. The code then reads the number of transferred bytes. The frame detection still needs a validity check (length, CRC), because idle gaps can also occur inside a damaged frame."],
  ["A long RS-232 link has random errors near a motor drive. Which hardware change most improves noise immunity?",
   null,
   [
     "Switch to RS-485 with shielded twisted pair, or add galvanic isolation",
     "Increase the baud rate to shorten the time that each bit is exposed to noise",
     "Remove the parity bit, which lowers the overhead of each frame",
     "Use thinner wire to lower cable capacitance and so reduce the pickup"
   ],
   "Single-ended signalling is sensitive to common-mode noise and ground shifts. Differential signalling rejects common-mode interference, and isolation removes ground loops. This is a system design decision, not something software alone can solve."],
  ["Why can a ground potential difference between two units damage or disturb a single-ended serial link?",
   null,
   [
     "The receiver sees signal plus ground offset, which can exceed its limits",
     "Ground has no effect on a serial link, since only the signal matters",
     "A ground offset changes only the baud rate that the receiver detects",
     "A ground offset only shifts the sample point of each received bit"
   ],
   "Signals are referenced to ground. A voltage offset between grounds adds to the signal and can cause errors or overstress. Isolation or differential links address this."],
  ["A requirement says 'the system shall detect loss of the speed message within 50 ms'. The message period is 10 ms. Which design is appropriate?",
   null,
   [
     "A receive timeout that declares loss within 50 ms, with a safe fall-back",
     "Wait for the next scheduled reset of the receiving unit to clear it",
     "Ignore the missing message and hold the last value until it returns",
     "Use a longer CRC polynomial on each message to detect its absence"
   ],
   "The timeout threshold must be chosen from the period, the jitter, the allowed false-alarm rate and the 50 ms limit. Test it by removing the message at runtime and measuring the reaction time."],
  ["Why are Interface Control Documents (ICDs) important in avionics software projects?",
   null,
   [
     "They define formats, units, scaling, ranges, timing and fault handling",
     "They define the compiler options and the build setup for each target unit",
     "They replace the software requirements document for the equipment",
     "They apply only to the hardware design and need no software trace"
   ],
   "Consistent interpretation of signals across systems is vital. ICD content traces to requirements, drives the data and control coupling analysis, and is the base for interface tests, so changes need controlled configuration management."],
  ["A signal is defined as a 16-bit unsigned integer with scale 0.01 and offset -40 (physical = raw × 0.01 − 40). What is the physical value for raw 0x1388 (5000)?",
   null,
   ["10.0",
    "50.0",
    "-40.0",
    "5000.0"],
   "5000 × 0.01 = 50.0, and 50.0 − 40 = 10.0. Check conversions with known test vectors in both directions, and define the rounding rules and invalid-value codes in the ICD."],
  ["What can go wrong if two teams interpret an ICD field as signed and unsigned respectively?",
   null,
   [
     "Large values flip sign or size yet can pass the CRC and range checks",
     "Nothing goes wrong, since the bit patterns are identical on both sides",
     "The bus stops working, because the controller rejects the signed frames",
     "The CRC fails on every message with a negative value in that field"
   ],
   "The bits arrive intact but the meaning differs. Range checks, explicit units and cross-team interface tests (including boundary values) catch the mismatch."],
  ["A receiver gets a message whose value is outside the specified physical range but whose CRC is correct. What should a robust design do?",
   null,
   [
     "Treat it as invalid, apply the specified fall-back and report it",
     "Use the value as received, because the CRC passed and it is recent",
     "Clamp it to the nearest limit and use it as if it were valid",
     "Reset the whole system each time such a value arrives at the bus"
   ],
   "The CRC proves transmission integrity only. A plausibility check protects against sender faults, wrong scaling and corrupted internal data. The handling must be specified and tested."],
  ["What is a 'black channel' approach in safety communication?",
   null,
   [
     "The safety layer treats the transport as untrusted, adding its own checks",
     "A transport that is certified to the same level as the safety layer",
     "A diagnostic channel that is hidden from the application software",
     "A channel that is certified never to fail, so no checks are needed"
   ],
   "The black-channel principle lets safety-related data cross standard networks by protecting it end to end in the safety layer. The assumptions about the residual error rate of the channel must be justified."],
  ["What type of test best checks the robustness of a protocol parser against malformed input?",
   null,
   [
     "Fault-injection and fuzz tests with truncated and corrupted frames",
     "Tests that send only valid frames at the nominal rate, repeated for hours",
     "A review of the parser's code comments and naming conventions",
     "A power-cycle test of the receiving unit during normal traffic"
   ],
   "Normal-range tests show correct operation; robustness tests show that invalid input is handled without crashes, hangs or memory corruption. For DO-178C these are requirements-based robustness cases, where the requirements specify the behaviour."],
  ["What is a protocol state machine's most important design property for robustness?",
   null,
   [
     "Every state defines behaviour for every event; none can deadlock",
     "It has as many states as possible, so every case gets its own state",
     "It keeps its state only in global variables shared by all tasks",
     "It never leaves its first state, which keeps the behaviour simple"
   ],
   "Unspecified event/state combinations become silent undefined behaviour. A complete transition table, with a defined error or ignore action, makes the logic verifiable and gives structural coverage a clear target."],
  ["Which statement is correct about I2C bus capacitance and speed?",
   null,
   [
     "Higher capacitance slows the rising edges and limits the speed",
     "Capacitance has no effect on I2C timing, only on the power drawn",
     "Capacitance matters for push-pull SPI lines, not for open-drain I2C",
     "More capacitance makes the bus edges sharper and the bus faster"
   ],
   "The rise time is roughly proportional to the pull-up resistance times the bus capacitance, and the I2C specification limits it for each mode. Long wires and many devices increase capacitance, so a buffer or a lower speed may be needed."],
  ["What is IEEE 1588 PTP used for in a networked embedded system?",
   null,
   [
     "Synchronising clocks across devices, using hardware timestamps",
     "Encrypting and authenticating frames between devices on the same network",
     "Routing time-critical messages between two separate networks",
     "Compressing periodic data before it is sent over the link"
   ],
   "PTP exchanges timestamped messages to estimate offset and delay. Achievable accuracy depends on hardware timestamping and on how symmetric the network delays are, so verify the figures for a specific design."],
  ["What does Time-Sensitive Networking (IEEE 802.1Qbv time-aware shaping) add to Ethernet?",
   null,
   [
     "Scheduled gates open each queue at set times, bounding the latency",
     "A bigger payload for every Ethernet frame, lowering the overhead",
     "A new connector and cable type, with a lower propagation delay",
     "Automatic code generation of the protocol stack in each switch"
   ],
   "TSN extends standard Ethernet with timing mechanisms. Time-aware shaping depends on synchronised clocks and a computed schedule. Check which TSN profiles and features your devices support."],
  ["Which statement about USB or any host-controlled bus is relevant to hard real-time embedded design?",
   null,
   [
     "The host schedules the transfers, so latency depends on the host",
     "Latency is always below 1 microsecond, whatever the host load",
     "Devices send whenever they choose, so latency depends on arbitration",
     "It has no framing of the data, so the host must supply the timing"
   ],
   "A polled host-controlled bus gives timing set by the host's schedule. Safety-critical control loops usually use a bus with deterministic access instead, or add application-level supervision."],
  ["Why should serialisation code avoid sending a `struct` by `memcpy` of the whole object between different software versions?",
   null,
   [
     "Padding, order and field sizes may change and break compatibility",
     "`memcpy` cannot copy a struct that contains arrays or nested structs",
     "Structs cannot be copied by `memcpy` between two different tasks",
     "It makes the compiler insert a checksum into the struct automatically"
   ],
   "A defined wire format with explicit offsets and a version field remains stable when internal structures change. Compatibility rules should be part of the ICD."],
  ["Which approach limits the effect of a corrupted message stream on a parser's memory use?",
   null,
   [
     "Use fixed-size buffers, and drop or reset the parser on overflow",
     "Allocate memory dynamically for each length that is received",
     "Ignore the length field and read until the next delimiter byte",
     "Store each frame in a growing list of segments until it is complete"
   ],
   "Allocating by an untrusted length gives denial-of-service or fragmentation. A bounded static buffer makes the worst-case memory visible and testable."]
]);
window.QUIZ_ADD("comm", [
  ["Two ARINC 429 transmitters must not be connected to the same wire pair. Why?",
   null,
   [
     "It has a single transmitter, so a second driver causes contention",
     "It supports multi-master arbitration between the transmitters on a pair",
     "The second transmitter would be needed on each pair for redundancy",
     "The wire pair is too thin to carry the current of two drivers"
   ],
   "Each ARINC 429 bus has exactly one transmitter and up to a limited number of receivers (check the specification for the count). Bidirectional exchange uses a second bus in the other direction."],
  ["What does the label field of an ARINC 429 word identify?",
   null,
   [
     "The type of parameter, such as altitude, usually given in octal",
     "The identity of the sending unit, written in octal on the word's label",
     "The cyclic redundancy check over all 32 bits of the word",
     "The transmission priority of the word, set by its octal value"
   ],
   "Labels are assigned in the ARINC 429 specification and equipment-specific documents. A receiver selects what to do with a word by its label, and the data format that follows (BNR, BCD, discrete) depends on the label definition."],
  ["How is odd parity used in ARINC 429?",
   null,
   [
     "The bit is set so that the number of 1 bits in the word is odd",
     "It corrects any single-bit error anywhere in the 32-bit word",
     "It is a 16-bit CRC computed over the label and data fields",
     "It is applied only to the label field, so data bits are unprotected"
   ],
   "A single parity bit detects any odd number of bit errors but not an even number, and it cannot locate or correct them. Many systems add application checks such as range, rate-of-change and timeouts."],
  ["On a MIL-STD-1553B bus, what is the role of the Bus Monitor?",
   null,
   [
     "It records the traffic passively, without taking part in it",
     "It controls all transfers and is the only unit allowed to transmit",
     "It switches between the two redundant buses after a failed transfer",
     "It acts as a backup remote terminal for the bus controller"
   ],
   "A bus monitor is passive. It is used for data recording and test. Only the Bus Controller initiates transfers."],
  ["What is the basic structure of a MIL-STD-1553B word?",
   null,
   [
     "20 bits: 3 sync bits, 16 information bits and 1 odd parity bit",
     "32 bits, of which the last 16 are a CRC over the data field",
     "8 bits per word, with a single even parity bit at the end",
     "A variable-length frame that begins with a length field and ends in a CRC"
   ],
   "Command, status and data words share this structure and differ in the sync pattern. The bit rate is 1 Mbit/s. As always, confirm the details against the standard."],
  ["What is the purpose of the transformer coupling used on MIL-STD-1553 buses?",
   null,
   [
     "Galvanic isolation and common-mode noise rejection on each stub",
     "An increase of the data rate that the bus can carry over long stubs",
     "Generation of the bit clock for each remote terminal on the bus",
     "Provision of a CRC for each word that the terminals send"
   ],
   "Transformer coupling isolates each terminal electrically and improves fault tolerance, for example against a short in one terminal's stub. Stub lengths and coupling type are specified in the standard."],
  ["How does a 1553 Bus Controller detect that a Remote Terminal did not respond?",
   null,
   [
     "It sees no status word in time and applies its retry policy",
     "The RT raises a dedicated interrupt line to the Bus Controller",
     "It receives an error report from the bus monitor after the timeout",
     "It waits indefinitely, since the protocol has no response timeout"
   ],
   "A missing response is detected by a no-response timeout. The BC's policy (retry on the same bus, on the alternate bus, mark the RT as failed) must be defined in the requirements and tested."],
  ["Which parameter of an AFDX virtual link limits how often a flow may send frames?",
   null,
   [
     "The BAG, the minimum interval between frames of the virtual link",
     "The longest MAC address that the end system may use",
     "The length of the cable between the end system and switch",
     "The number of sub-virtual-links that the end system may use"
   ],
   "The BAG and the maximum frame length define the bandwidth of each VL. Traffic shaping at the end system and policing in the switch keep the flows within the contract, so latency bounds can be computed by network calculus."],
  ["In AFDX, what is the function of 'jitter' limits at the end system?",
   null,
   [
     "They bound how far send times may deviate from the schedule",
     "They define how many redundant cables the end system must use",
     "They set the largest payload size of each frame on the link",
     "They set the number of virtual links that a switch may carry"
   ],
   "Maximum allowed jitter at the source is part of the VL contract and is used in the end-to-end latency analysis. Software that schedules sends must respect it."],
  ["Which statement distinguishes ARINC 653 sampling ports from queuing ports for inter-partition communication?",
   null,
   [
     "A sampling port keeps the latest message; a queuing port buffers in FIFO order",
     "A sampling port queues all messages, and a queuing port keeps only one",
     "Both port types buffer messages the same way and differ only in names",
     "Sampling ports exist only for access to hardware devices from partitions"
   ],
   "Sampling ports suit periodic status data where only the latest value matters, and queuing ports suit event or command streams that must not be lost. The refresh-period attribute gives the validity of sampled data."],
  ["A message has a 10 ms period and the receiver runs a 20 ms task. What is the worst-case effect on data age?",
   null,
   [
     "Data can be up to one message period plus the receiver task period old",
     "There is no effect on data age, because the controller buffers each message",
     "The data is always at most one message period old at the consumer",
     "The data is always newer than 1 ms when the consumer task reads it"
   ],
   "Latency across sampling and delays adds up. End-to-end timing analysis considers the producer period, network latency and consumer period. Mismatched rates cause aliasing or unused samples."],
  ["Why can a receiver that is slower than the producer lose messages even if the bus has spare capacity?",
   null,
   [
     "The queue overflows when messages arrive faster than they are removed",
     "Messages expire on their own after some time in the receive queue",
     "The CRC of the messages is corrupted whenever the bus load is high",
     "The cable is too long for the bit rate, which corrupts some frames"
   ],
   "Buffer sizing is part of interface design. If overflow can occur, the behaviour (drop oldest, drop newest, flag overflow) must be defined and tested, and counters should record it."],
  ["What is the usual relationship between CAN bit rate and maximum bus length?",
   null,
   [
     "A higher bit rate needs a shorter bus (about 40 m at 1 Mbit/s, verify)",
     "A higher bit rate allows a longer bus, as signals travel faster",
     "They are independent, so any length works up to the cable limit",
     "Length is limited only by the CRC width that the frames carry"
   ],
   "The signal must travel along the bus and back within a fraction of the bit time for arbitration to work. Commonly quoted rules of thumb depend on the transceiver and cable, so check the specification and use bit-timing calculations for the actual network."],
  ["A CAN controller reports many 'bit errors' only when the bus load is high. Which cause is most plausible?",
   null,
   [
     "Marginal signal or bit timing that only shows up with more traffic",
     "Too many message objects configured in the CAN controller's mailbox set",
     "A watchdog window that is set too short in the CAN controller",
     "The controller receive FIFO overflowing, which it flags as a bit error"
   ],
   "Bit errors appear when the node reads a level different from what it sent. Poor termination or timing that is only just acceptable shows up more often with many transitions. Measure the bus with an oscilloscope and check the sampling point configuration."],
  ["What is the effect of mixing nodes with different CAN bit-timing sample points on one bus?",
   null,
   [
     "It can be acceptable if each setting is valid, but it needs verifying",
     "It always works, since each node resynchronises on every edge anyway",
     "It always fails on a shared bus, since all nodes must use one setting",
     "It changes the arbitration order of frames, as the sample points differ"
   ],
   "Networks normally specify one bit timing (rate and sampling point range). Deviations need an analysis of delay and oscillator tolerance. Some standards fix the sampling point for all nodes."],
  ["Why does a node with an inaccurate oscillator (for example an unbuffered RC) cause problems on CAN?",
   null,
   [
     "Its bit timing deviates, so it can exceed the resynchronisation limit",
     "CAN needs no accurate clocks, since every edge resynchronises the node at once",
     "It raises the dominant level on the bus for all the other nodes",
     "It reduces the differential voltage on the bus for all other nodes"
   ],
   "CAN controllers tolerate only a limited oscillator tolerance (the allowed value depends on bit-timing settings). Crystal or ceramic resonators are normally required. Check the specification for the tolerance calculation."],
  ["How can software verify that a received SPI flash or sensor frame is complete when the protocol has no CRC?",
   null,
   [
     "Use known-answer reads, plausibility checks, or a higher-layer CRC",
     "Assume it is complete, because SPI is synchronous and cannot lose bits",
     "Check only the first byte received, since the rest is clocked with it",
     "Check that the clock polarity bit in the control register is set"
   ],
   "The bus itself provides no error detection in plain SPI. Checks at application level compensate, for example by reading identification registers at start-up and repeating critical reads."],
  ["What does a negative acknowledgement (NACK) from an I2C slave during a write mean for the master?",
   null,
   [
     "The slave did not accept the byte; stop or retry by its rules",
     "The transfer succeeded and the slave is ready for the next byte",
     "The slave is busy stretching the clock, so the master must wait on it",
     "The master must continue writing the next byte, then check at the end"
   ],
   "Many devices NACK while busy (for example during an internal EEPROM write cycle) and accept again later (acknowledge polling). Others NACK for bad commands. The requirement should define retries and limits."],
  ["Why is the order of byte transmission in a multi-byte field part of the interface specification?",
   null,
   [
     "Endianness may differ, and a wrong assumption reverses the value",
     "Byte order never matters on the wire, as hardware swaps it back",
     "Only the compiler decides the byte order, so it needs no specification",
     "It affects only text strings and never numeric fields on the wire"
   ],
   "Serialisation is explicit: define the byte order, the field layout and the alignment, and test with both example values and boundary values at the interface."],
  ["Which method best proves that a communication interface meets its timing requirement under maximum load?",
   null,
   [
     "Worst-case analysis plus on-target stress tests with fault injection",
     "A single test at idle load on the target, repeated several times",
     "A code review of the driver against the timing requirement text",
     "A simulation of the bus at nominal load with an ideal zero-delay driver"
   ],
   "Average values do not show worst cases. Analysis gives the bound, and stress tests check that the analysis assumptions are valid. Record the configuration and the conditions."],
  ["What is the reason to test a protocol stack with a frame whose CRC is correct but whose content violates the specification?",
   null,
   [
     "To confirm the receiver does not rely on the CRC alone",
     "To test that the CRC hardware of the controller works",
     "To raise the bus load so the timing limits are stressed",
     "To check that the baud rate of the link is within tolerance"
   ],
   "Semantic errors, for example reserved values or impossible combinations, can come from a faulty sender or corrupted memory before the CRC was computed. Robust receivers check them."],
  ["A system uses UART at 3 Mbaud with an MCU running at 8 MHz. What is the likely problem?",
   null,
   [
     "The baud generator may not make 3 Mbaud accurately from the clock",
     "UART cannot run above 115200 baud with any clock, whatever the divider",
     "No problem, since 3 Mbaud is a whole division of an 8 MHz clock",
     "The baud rate is set by the parity and stop bits of the frame"
   ],
   "The achievable baud rates are integer divisions of the peripheral clock (with some oversampling). A rate that needs a divisor below one or has a large fractional error gives framing errors. Calculate the actual error from the reference manual's formula."]
]);
window.QUIZ_ADD("comm", [
  ["In a request/response protocol over an unreliable link, why should each request carry a unique sequence or transaction ID?",
   null,
   [
     "So the requester can match a reply and discard late or duplicate ones",
     "To make each frame longer, so that it is easier to detect on a noisy bus",
     "To select the baud rate of the link for each transaction at run time",
     "To replace the CRC of the frame, since the ID also detects corruption"
   ],
   "After a timeout and retry, a late response to the first request can arrive and be mistaken for the answer to the second. A transaction ID separates them. This also supports duplicate detection at the responder."],
  ["Which statement about a checksum of the whole message including its own checksum field is correct?",
   null,
   [
     "Exclude the field or set it to a defined value while computing",
     "Including it makes the checksum self-correcting for single-bit errors",
     "It must always be computed twice, once by each side, and compared",
     "It makes the protocol faster on the link, since no CRC is needed"
   ],
   "Sender and receiver must compute over identical bytes. Many protocols define that the CRC covers everything before it, or that the verification of the whole message including the CRC gives a fixed residue. Misunderstanding this is a common interoperability bug."]
]);
