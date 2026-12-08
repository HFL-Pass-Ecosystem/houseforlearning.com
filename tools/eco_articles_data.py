"""Plain-language summaries of the free knowledge items, written for learners.
Each entry: lead (one line that makes you want to read), screens (short heading and text), takeaway (one line),
optional fields (what a template or form holds) and short (a clip line).
These are learning summaries, not design or safety instructions: the standard and the maker's data decide."""

A = {}


def add(id_, lead, screens, takeaway, fields=None, tags=None):
    A[id_] = dict(lead=lead, screens=screens, takeaway=takeaway, fields=fields or [], tags=tags or [])


add('K-DEF-01', 'Breaker, disconnector, release: six words people mix up.',
    [('Circuit-breaker', 'A switch that carries normal current and also opens by itself on overload or short-circuit. You can close it again afterwards.'),
     ('Disconnector', 'Gives a clear open gap so people can work safely. On its own it is not made to break load or fault current.'),
     ('Current-limiting', 'Opens so fast that the fault current never reaches its full peak. Cables and boards feel less stress.'),
     ('Plug-in and withdrawable', 'Plug-in: sits on a base and is changed with the power off. Withdrawable: slides out on rails to test or change it without opening the whole board.'),
     ('Release', 'The part inside that decides when to open. It can be thermal, magnetic or electronic.')],
    'Know the word, then pick the device.', tags=['breaker', 'definitions'])

add('K-DEF-02', 'Overload, short-circuit, residual current: three different faults.',
    [('Overload', 'Too much current for too long, for example too many loads on one cable. Heat builds slowly.'),
     ('Short-circuit', 'A path of almost no resistance between live conductors. Current can reach many times the rating in milliseconds.'),
     ('Residual current', 'Some current leaks to earth, through damaged insulation or a person. Phase and neutral currents no longer match.'),
     ('Who protects what', 'Overload: the thermal part of a breaker. Short-circuit: the magnetic part. Residual current: an RCD.')],
    'Three faults, three kinds of protection.', tags=['faults', 'RCD'])

add('K-DEF-03', 'Ue, Ui, Uimp, In, IΔn: the numbers on every device label.',
    [('Ue', 'Rated operational voltage. The voltage the device is designed to work at.'),
     ('Ui', 'Rated insulation voltage. The highest voltage the insulation is designed for. It is the reference for insulation tests.'),
     ('Uimp', 'Rated impulse withstand voltage, in kV. The short surge the device can survive.'),
     ('In', 'Rated current. The current the device can carry as designed.'),
     ('IΔn', 'Rated residual operating current of an RCD. Where people need protecting it is commonly 30 mA.')],
    'Read the label before you choose.', tags=['ratings'])

add('K-DEF-04', 'Icu, Ics, Icw, Icm: how big a fault can a breaker survive?',
    [('Icu', 'Ultimate breaking capacity. The highest fault current the breaker can break. After that it may need to be replaced.'),
     ('Ics', 'Service breaking capacity, given as a share of Icu. The breaker can break this and keep working.'),
     ('Icw', 'Short-time withstand. The current it can carry for a set time, such as one second, without opening. It helps selectivity.'),
     ('Icm', 'Making capacity. The highest peak current it can close onto.'),
     ('Category A and B', 'Category A has no short-time withstand rating. Category B has one, so it can wait on purpose while a breaker downstream clears the fault.')],
    'Pick a breaker that beats the fault at its location.', tags=['short-circuit', 'ratings'])

add('K-DEF-05', 'How many times can a breaker open and close?',
    [('Mechanical durability', 'The number of operations with no current flowing.'),
     ('Electrical durability', 'The number of operations while carrying current at the rated load.'),
     ('Why it matters', 'A device that is switched often, such as a motor feeder, wears out sooner than one that only trips on faults.'),
     ('Use the maker\'s table', 'The numbers are in the maker\'s data. Plan maintenance and replacement from them, not from guesswork.')],
    'Count the operations, plan the replacement.', tags=['durability'])

add('K-NOTE-01', 'Thermal, magnetic or electronic: which release do you need?',
    [('Thermal-magnetic', 'A bimetal strip handles overload. An electromagnet handles short-circuit. Simple, robust and common.'),
     ('Magnetic-only', 'No overload element. Used for motor circuits together with a separate overload relay.'),
     ('Electronic', 'Adjustable long-time, short-time, instantaneous and earth-fault settings, often with metering.'),
     ('How to choose', 'Fixed loads: thermal-magnetic. Motors: magnetic-only plus relay. Large feeders that need selectivity: electronic.'),
     ('Check the data', 'Always confirm the settings range in the maker\'s data for the exact device.')],
    'Match the release to the load.', tags=['trip unit', 'MCCB'])

add('K-NOTE-02', 'RCD types AC, A and B: the wrong one can be blind.',
    [('Type AC', 'Trips on smooth alternating residual current only.'),
     ('Type A', 'Trips on alternating and pulsating direct residual current, as produced by many electronic loads.'),
     ('Type B', 'Also trips on smooth direct and high-frequency residual current, as from some drives, solar inverters and chargers.'),
     ('Choose by the load', 'Ask what residual current the load can produce. Follow the load maker\'s instruction.')],
    'Wave form decides the type.', tags=['RCD', 'safety'])

add('K-NOTE-03', 'B, C, D, K, Z: the letter on a miniature breaker.',
    [('B', 'Trips at about 3 to 5 times rated current. Suits long cables and resistive loads.'),
     ('C', 'About 5 to 10 times. The usual choice for lighting and small motors.'),
     ('D', 'About 10 to 20 times. For loads with heavy inrush such as transformers.'),
     ('K', 'About 8 to 14 times. For motors and other inductive loads.'),
     ('Z', 'About 2 to 3 times. Protects sensitive electronics.')],
    'The letter tells you how patient the breaker is.', tags=['MCB', 'curves'])

add('K-NOTE-04', 'Cut the fault before it peaks.',
    [('Prospective current', 'The current that would flow in a fault if nothing stopped it.'),
     ('Current-limiting', 'The breaker opens before the peak. The real peak current and the energy (I²t) are lower.'),
     ('The benefit', 'Less stress on busbars, cables and the devices downstream. It can also allow back-up protection.'),
     ('Read the curves', 'The maker\'s limitation curves give peak and I²t for each prospective current.')],
    'Lower peak, lower energy, lower damage.', tags=['limitation'])

add('K-APP-01', 'Touch a live metal part. Who protects you?',
    [('Indirect contact', 'Touching a metal part that has become live because of a fault.'),
     ('Two defences', 'Earthing, and a device that disconnects fast enough when the fault happens.'),
     ('Residual current', 'An RCD of 30 mA gives additional protection where a person could be part of the leakage path.'),
     ('Test it', 'Press the test button on a regular basis. Design and testing belong to qualified people following local rules.')],
    'Earth it, disconnect it fast, add an RCD.', tags=['safety', 'RCD'])

add('K-APP-02', 'Lighting circuits: protect them and command them.',
    [('Small breakers', 'Lighting is usually protected by miniature breakers, often curve B or C.'),
     ('Inrush', 'LED drivers draw a short surge on switch-on. A curve C breaker and sensible group sizes avoid false trips.'),
     ('Command', 'For large groups use a contactor or relay with a manual override.'),
     ('Add an RCD', 'Add residual current protection where local rules ask for it.')],
    'Right curve, sensible groups, a manual override.', tags=['lighting'])

add('K-APP-03', 'Only the nearest breaker should open.',
    [('Discrimination', 'Also called selectivity. Only the breaker nearest the fault opens and the rest of the plant stays on.'),
     ('Back-up', 'An upstream breaker helps a smaller one that alone could not break the fault. Both may open.'),
     ('Use the tables', 'Makers publish coordination tables. Ratings and settings must be checked together.'),
     ('Why it pays', 'One fault should not switch off the whole building.')],
    'Choose for selectivity or for back-up, and know which.', tags=['coordination'])

add('K-APP-04', 'Why a panel needs a small heater.',
    [('The problem', 'Warm damp air cools overnight and leaves water inside the board.'),
     ('The cure', 'A small heater keeps the inside a few degrees above the outside air.'),
     ('Place it well', 'Fit it away from cables and keep the clearances the maker gives.'),
     ('Save energy', 'Use a thermostat or hygrostat, and count the heater in the temperature-rise check.')],
    'Dry inside, safe outside.', tags=['panels'])

add('K-APP-05', 'Neat wiring inside a board is safer wiring.',
    [('Keep apart', 'Separate power wiring from control wiring.'),
     ('Mark it', 'Use the right size and colour, and label both ends of every wire.'),
     ('Support it', 'Respect bend radius and fix the wire so terminals take no strain.'),
     ('Tighten right', 'Tighten terminals to the maker\'s torque value, then mark them.')],
    'Label it, support it, torque it.', tags=['panels', 'wiring'])

add('K-APP-06', 'Heavy loads start slowly. Is your starter ready?',
    [('The problem', 'Fans and crushers take a long time to reach speed. A standard overload relay can trip while the motor is still starting.'),
     ('Trip class', 'A relay of class 20 or 30 tolerates a longer start than class 10.'),
     ('Or soft start', 'A soft starter limits the current while the motor accelerates.'),
     ('Check the duty', 'Check the contactor duty category and the real run-up time with the maker.')],
    'Long start, long trip class.', tags=['motors'])

add('K-APP-07', 'How long can a cable be before the breaker stops protecting it?',
    [('The problem', 'A long cable has more impedance. A short-circuit at the far end may not draw enough current for a fast trip.'),
     ('What decides', 'The breaker curve, the cable size and the supply.'),
     ('Curve helps', 'A B curve allows longer cables than C or D.'),
     ('Second check', 'Voltage drop is a separate check. Use tables or calculation for both.')],
    'Check the far end, not only the near end.', tags=['cables'])

add('K-APP-08', 'A tested board is a proven board.',
    [('Verified by test', 'Type-tested assemblies are proven for temperature rise, short-circuit withstand and insulation.'),
     ('Other routes', 'Temperature rise can also be verified by calculation or design rules in the standard.'),
     ('Changes matter', 'Adding devices or choosing a smaller enclosure can break the verification.'),
     ('Keep the record', 'Keep the verification record with the board.')],
    'Do not change a verified board without re-checking.', tags=['IEC 61439'])

add('K-PUB-01', 'How to read a product data sheet in one minute.',
    [('Ratings', 'Start with voltage, current and breaking capacity.'),
     ('Dimensions', 'Check the size and the mounting before you order.'),
     ('Curves', 'Tripping and limitation curves show how the device behaves.'),
     ('The year', 'Keep the issue year of the document. Ratings and standards change over time.')],
    'Ratings, size, curves, year.', tags=['data sheets'])

add('K-PROC-01', 'Who does what? One chart answers it.',
    [('What it is', 'A chart that names each role and what that role does, decides or approves.'),
     ('Why it helps', 'Quality, safety and environment systems all ask for clear responsibilities.'),
     ('How to use it', 'List the tasks down the side, the roles across the top, and mark one owner for each task.'),
     ('Keep it live', 'Review it when a person or a process changes.')],
    'One owner for every task.', fields=['Task or process step', 'Responsible (does it)', 'Accountable (answers for it)', 'Consulted', 'Informed', 'Reviewed on'], tags=['templates', 'quality'])

add('K-PROC-02', 'A risk register in five columns.',
    [('What it is', 'A list of what could go wrong, how likely, how bad, and what you do about it.'),
     ('Score it', 'Multiply likelihood by impact for a simple score. Handle the highest first.'),
     ('Name an owner', 'Every risk has one person and one review date.'),
     ('Close the loop', 'Record the action taken and score again.')],
    'List it, score it, own it.', fields=['Risk', 'Cause', 'Likelihood (1 to 5)', 'Impact (1 to 5)', 'Score', 'Action', 'Owner', 'Review date'], tags=['templates', 'quality'])

add('K-PROC-03', 'Log every incident, even the small ones.',
    [('What it is', 'A record of each accident, near miss or complaint.'),
     ('What to write', 'Date, place, what happened, who was affected, the immediate action.'),
     ('Find the cause', 'Write the cause, then the corrective action and who closes it.'),
     ('Learn', 'Review the register for patterns every month.')],
    'Small events warn of big ones.', fields=['Date', 'Place', 'What happened', 'People affected', 'Immediate action', 'Cause', 'Corrective action', 'Owner', 'Closed on'], tags=['templates', 'safety'])

add('K-PROC-04', 'An internal audit checklist you can use today.',
    [('Purpose', 'Check that the work is done the way the procedure says.'),
     ('Ask and see', 'For each requirement ask the person, then look at the record.'),
     ('Mark it', 'Conforming, minor, major or observation.'),
     ('Follow up', 'Each finding gets an action, an owner and a date.')],
    'Ask, see the record, mark, follow up.', fields=['Requirement', 'Question', 'Evidence seen', 'Result', 'Finding', 'Action', 'Owner', 'Due date'], tags=['templates', 'quality'])

add('K-PROC-05', 'One list that tells you which document is current.',
    [('What it is', 'A master list of every controlled document, its number, issue and owner.'),
     ('Why it matters', 'People should never work from an old copy.'),
     ('Keep it short', 'One line per document, with the date of the last review.'),
     ('Retire cleanly', 'Mark old issues as withdrawn so nobody uses them.')],
    'One list, one truth.', fields=['Document number', 'Title', 'Issue', 'Owner', 'Approved on', 'Review due', 'Where kept', 'Status'], tags=['templates', 'quality'])

add('K-FORM-JC', 'The job card that travels with every panel.',
    [('What it is', 'One sheet that follows a panel from the first part to hand-over.'),
     ('What it holds', 'Job number, drawing issue, bill of materials, assemblers and dates.'),
     ('Sign as you go', 'Each stage is signed when finished, never in advance.'),
     ('Why it helps', 'If a fault appears later, the card shows who did what and when.')],
    'Sign each stage when it is done.', fields=['Job number', 'Customer', 'Panel reference', 'Drawing issue', 'Bill of materials checked', 'Assembler', 'Start date', 'Finish date', 'Torque check done', 'Signed by'], tags=['forms', 'panels'])

add('K-FORM-SI', 'Stage inspection: catch the mistake early.',
    [('What it is', 'A short check at the end of each build stage.'),
     ('Typical stages', 'Mechanical fit, power wiring, control wiring, ready for test.'),
     ('Pass or rework', 'Each item is pass or fail. A fail goes back with a note.'),
     ('Sign it', 'The inspector signs and dates each stage.')],
    'Find it at the stage, not at the end.', fields=['Job number', 'Stage', 'Check item', 'Pass or fail', 'Rework note', 'Inspector', 'Date'], tags=['forms', 'quality'])

add('K-FORM-FAT', 'The certificate that proves a panel works before it ships.',
    [('What it is', 'The record of the factory acceptance test.'),
     ('Tests', 'Visual check, wiring check, insulation resistance, dielectric test, protective circuit continuity, function test.'),
     ('Results', 'Write the value or pass for every test, with the instrument used.'),
     ('Witness', 'The customer or witness signs next to the test engineer.')],
    'No certificate, no shipment.', fields=['Job number', 'Panel reference', 'Standard', 'Test', 'Result', 'Instrument and serial number', 'Tested by', 'Witnessed by', 'Date'], tags=['forms', 'testing'])

add('K-FORM-DOC', 'Declaration of conformity in plain words.',
    [('What it is', 'The maker states that the product meets the named standards.'),
     ('What it names', 'Maker, product, standards and the legal rules that apply.'),
     ('Who signs', 'A person with authority to speak for the company.'),
     ('Keep a copy', 'Keep it with the technical file.')],
    'A promise on paper, backed by tests.', fields=['Manufacturer', 'Product and type', 'Standards applied', 'Statement of conformity', 'Place and date', 'Name and role of signatory', 'Signature'], tags=['forms', 'compliance'])

add('K-FORM-SR', 'A service report the customer can follow.',
    [('What it is', 'A record of what was found and what was done on site.'),
     ('Facts first', 'Customer, site, date, fault found, readings taken.'),
     ('Then actions', 'Work done, parts used, and what is still to do.'),
     ('Sign off', 'Both the engineer and the customer sign.')],
    'Write what you saw, what you did.', fields=['Customer', 'Site', 'Date', 'Fault found', 'Readings', 'Work done', 'Parts used', 'Recommended next step', 'Engineer signature', 'Customer signature'], tags=['forms', 'service'])

add('K-KPI-01', 'On time, in full: four numbers every delivery team watches.',
    [('On-time-in-full', 'Share of orders that arrive on the promised date with the full quantity.'),
     ('Lead time', 'Days from order to delivery.'),
     ('Stock turns', 'Cost of goods sold in a year divided by average stock. Higher means stock moves faster.'),
     ('Complaint rate', 'Complaints divided by orders in the same period.')],
    'What you measure, you improve.', fields=['Measure', 'Formula', 'Period', 'Target', 'Owner'], tags=['KPI', 'delivery'])
