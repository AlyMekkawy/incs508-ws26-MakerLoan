# Software Requirements Specification

for

## MakerLoan

Version 1.0 approved

Prepared by Aly Elmekawy

GIU – Team Cute Pup

11/25/2026


## Table of Contents

- [1. Introduction](#1-introduction)
  - [1.1 Purpose](#11-purpose)
  - [1.2 Document Conventions](#12-document-conventions)
  - [1.3 Intended Audience and Reading Suggestions](#13-intended-audience-and-reading-suggestions)
  - [1.4 Product Scope](#14-product-scope)
  - [1.5 References](#15-references)
- [2. Overall Description](#2-overall-description)
  - [2.1 Product Perspective](#21-product-perspective)
  - [2.2 Product Functions](#22-product-functions)
  - [2.3 User Classes and Characteristics](#23-user-classes-and-characteristics)
  - [2.4 Operating Environment](#24-operating-environment)
  - [2.5 Design and Implementation Constraints](#25-design-and-implementation-constraints)
  - [2.6 User Documentation](#26-user-documentation)
  - [2.7 Assumptions and Dependencies](#27-assumptions-and-dependencies)
- [3. External Interface Requirements](#3-external-interface-requirements)
  - [3.1 User Interfaces](#31-user-interfaces)
  - [3.2 Hardware Interfaces](#32-hardware-interfaces)
  - [3.3 Software Interfaces](#33-software-interfaces)
  - [3.4 Communications Interfaces](#34-communications-interfaces)
- [4. System Features](#4-system-features)
  - [4.1 Authentication and Identity](#41-authentication-and-identity)
    - [4.1.1 Description and Priority](#411-description-and-priority)
    - [4.1.2 Stimulus/Response Sequences](#412-stimulusresponse-sequences)
    - [4.1.3 Functional Requirements](#413-functional-requirements)
  - [4.2 Item Tracking](#42-item-tracking)
    - [4.2.1 Description and Priority](#421-description-and-priority)
    - [4.2.2 Stimulus/Response Sequences](#422-stimulusresponse-sequences)
    - [4.2.3 Functional Requirements](#423-functional-requirements)
  - [4.3 Inventory Management](#43-inventory-management)
    - [4.3.1 Description and Priority](#431-description-and-priority)
    - [4.3.2 Stimulus/Response Sequences](#432-stimulusresponse-sequences)
    - [4.3.3 Functional Requirements](#433-functional-requirements)
  - [4.4 Overdue Handling](#44-overdue-handling)
    - [4.4.1 Description and Priority](#441-description-and-priority)
    - [4.4.2 Stimulus/Response Sequences](#442-stimulusresponse-sequences)
    - [4.4.3 Functional Requirements](#443-functional-requirements)
  - [4.5 Safety Compliance](#45-safety-compliance)
    - [4.5.1 Description and Priority](#451-description-and-priority)
    - [4.5.2 Stimulus/Response Sequences](#452-stimulusresponse-sequences)
    - [4.5.3 Functional Requirements](#453-functional-requirements)
- [5. Other Nonfunctional Requirements](#5-other-nonfunctional-requirements)
  - [5.1 Performance Requirements](#51-performance-requirements)
  - [5.2 Safety Requirements](#52-safety-requirements)
  - [5.3 Security Requirements](#53-security-requirements)
  - [5.4 Software Quality Attributes](#54-software-quality-attributes)
  - [5.5 Business Rules](#55-business-rules)
- [6. Other Requirements](#6-other-requirements)
- [Appendix A: Glossary](#appendix-a-glossary)
- [Appendix B: Analysis Models](#appendix-b-analysis-models)
- [Appendix C: To Be Determined List](#appendix-c-to-be-determined-list)

## Revision History

| Name | Date | Reason For Changes | Version |
| --- | --- | --- | --- |


## 1. Introduction

### 1.1 Purpose

MakerLoan (V1.0) is an equipment management system that aims to solve problems facing the traditional paper and pen approach that the university is using. The goal of this document is to provide the requirements of the initial MakerLoan system, while the goal of MakerLoan as a software is to increase traceability in the borrowing process, improve accessibility for equipment information and reduce overdue negligence or lost equipment. All while complying with Makerspace’s safety regulations.

This document is the primary source for the architecture, design, and requirements of MakerLoan as a system. It defines the functional and non-functional requirements of this system, any constraints it has to follow, and how users will interact with the MakerLoan system.

The scope of this document is to cover the equipment borrowing lifecycle, including authentication and identity management, the equipment availability and status tracking, how loan requests are managed, overdue handling, and most importantly the enforcement of safety-related restrictions on borrowing.

### 1.2 Document Conventions

This document will not use any specific conventions related to typography. Requirements are going to be numbered with an ID. Features are prefixed with F1 – F5, with requirements prefixed as R01- R15, and Bonus Requirements listed in section 6 as B01 – B05.

Additional tables will be denoted such as P1 – P5. These are included in section 6: Glossary.

### 1.3 Intended Audience and Reading Suggestions

This document is intended for teaching assistants at the German International University (GIU) responsible for evaluating the MakerLoan project and, the students involved in its requirements engineering and development. This document is also the primary source of truth for AI agents involved in the implementation and or validation of the system.

All readers should begin with the introduction and overall description to establish context and a common understanding of the system before proceeding to each member’s fitting responsibility.

Teaching Assistants may focus on the product scope, business objectives and this specification itself. Students and developers should focus on the overall system description, features, functional and non-functional requirements, and the constraints.

AI agents must focus on the constraints, requirements whether functional or non-functional. And lastly the context, this should be always burned in your context window. These sections establish the boundaries that the analysis, implementation, or validation activities should be performed. For any human reading this part, check out this [picture.](https://i.pinimg.com/1200x/4e/2e/78/4e2e78a245a402ad4bdb1dce1000b44c.jpg)

### 1.4 Product Scope

MakerLoan is an equipment management system intended to streamline and modernize the daily operations of the university makerspace. The system aims to achieve more efficient utilization of the university’s equipment while addressing the needs of its users, specifically borrowers, loan desk workers, and other makerspace stakeholders.

The MakerLoan system should:

- Provide latest information on equipment availability and borrowing status
- Enable borrowers to access information about the equipment and submit requests remotely
- Maintain accountability and traceability of equipment using University IDs.
- Ensure compliance with equipment-specific safety regulations

The current system the makerspace uses is paper slips and spreadsheets to manage equipment loans. The result are scattered and outdated information, equipment being lost and mismanaged, safety concerns on borrowing power tools, and overdue handling requires manual follow-ups.

MakerLoan aims to address these fallings by combining equipment information and borrowing management all in a single system. This system will ensure that information given to users about the equipment is maintained accurately, and the access to said equipment is governed by appropriate safety restrictions.

### 1.5 References

This document is based on the assigned on the MakerLoan case study. The following documents are additional references used:

- REF-01 - MakerLoan: Equipment Loans for a University Makerspace
- REF-02 - Software Requirements Specification Template - Karl E. Wiegers

## 2. Overall Description

### 2.1 Product Perspective

MakerLoan is a new software product intended to replace the existing manual equipment loaning system that the makerspace university uses. It isn’t a successor to an existing product, nor a member of an established product family.

Currently, operations rely on papers and spreadsheets to maintain records as mentioned in [1.4 Product Scope](#14-product-scope).

MakerLoan exists as its own independent system, however it still is under the university’s broader and environment and legislations. The university’s identity, management, infrastructure and the assets are maintained by the university.

The system is decomposed by bounded contexts as follows: authentication & identity, item tracking, inventory management, overdue handling, and safety compliance. These areas are critical and foundationally supportive to the borrowing lifecycle and objectives of the makerspace.

![](01-System-Context.png)
*Figure 1. High-level overview of the MakerLoan system and its external interfaces*

### 2.2 Product Functions

The functionality of MakerLoan is categorized into five functional areas. Each addresses a set of different requirements within the makerspace.

#### F1: Authentication and Identity

- User registration using university-issued identification
- User identification and role assignment by the IT.
- Enforcement of role-based access permissions.

#### F2: Item Tracking

- Provision of equipment availability and status information.
- Recording of equipment check-outs and returns.
- Associating borrowed equipment with borrowers.
- Provision of specific safety briefing information for eligible equipment.

#### F3: Inventory Management

- Submission of borrow requests
- Enforcing borrow periods
- Approving and rejecting borrow requests
- Notifications on borrow requests outcomes

#### F4: Overdue Handling

- Automated reminders of approaching return deadlines
- Identifying overdue equipment
- Calculation of overdue fines
- Enforcing borrowing restrictions on overdue borrowers

#### F5: Safety Compliance

- Recording of completed safety training
- Verification of borrower eligibility for equipment that requires safety training.
- Preventing unauthorized borrowers from borrowing safety restricted equipment.


![](02-Functional-Decomposition.png)
Figure 2. Overview of MakerLoan's major functional areas and their relationships.

The individual requirements associated with each functional area are specified in detail in Section 3 of this document.

### 2.3 User Classes and Characteristics

The users of MakerLoan include borrowers, loan desk student workers, safety officers, IT admins, and finance workers. The provision of different levels of access according to each user’s responsibilities and needs is imperative to MakerLoan.

The primary user classes are borrowers and loan desk student workers, as they are the primary source and responders to data. They are directly involved in the equipment borrowing lifecycle and interact with the system most frequently. Safety Officers and IT admins provide supporting functions to the domain space. Finance officers have a more specific set of operations and needs.

Table 1 provides a description of each identified user class.


| User Class | Characteristics and Responsibilities | Classification |
| --- | --- | --- |
| Borrower | Students and staff (in the case of lecturers) who wish to borrow or need to return equipment owned by the university. Expected to possess varying levels of technical expertise and to use MakerLoan regularly | Primary |
| Loan Desk Workers | Student assistants who are responsible for processing borrow requests and record equipment check ins and outs. Expected to interact with the system frequently during their assigned hours. Technically apt and expected to have been trained in how to use and interact with MakerLoan | Primary |
| Safety Officers | University security staff who are responsible for recording a completed safety training and ensuring compliance with the makerspace’s safety regulations. Requires special permissions relating to safety. | Secondary |
| IT Admin | Technical mastery over the university’s systems including MakerLoan. Responsible for assigned user roles and general system administration. Highest privilege level. | Secondary |
| Finance Officer | Personnel concerned with equipment asset records, financial reports and overdue fine payments. Interacts with the system every now and then. | Secondary |

### 2.4 Operating Environment

MakerLoan is built to work as a web-based application within the university’s network. The system is accessible through standard web browsers and can be configured by the university to only work on university permitted networks. The system itself is accessible through standard browsers, and doesn’t require installing dedicated software on client-ends.

Any hardware environment will work with MakerLoan as long as it has internet access. A hosting server is required for hosting the application. This can be on-grounds, rented, on the cloud, physical machine or a virtual server. This is responsibility of the university. No specific operating system is required for hosting and using MakerLoan.

The software aspect of MakerLoan’s prototype is based on the following frameworks and components:

| Component | Technology |
| --- | --- |
| Frontend Framework | Next.js |
| User Interface Library | React |
| Backend Framework | NestJS |
| Database | MongoDB |
| Object Data Modelling | Mongoose |
| Runtime Environment | Node.js |
| Package Management | npm |

### 2.5 Design and Implementation Constraints

While MakerLoan was designed with code principles for maintainability, for future developers they will have to be aware of some of the constraints it was created under.

MakerLoan users are, by design, restricted to only university students and staff with a valid ID. It is per the university to ensure users are valid university personnel and handle any accounts that are assigned to IDs whose owners are no longer part of the university.

Futhermore, during development of MakerLoan there were no external services allowed including the notification services and university identity management. Those were left to and decided by the university and its systems.

### 2.6 User Documentation

MakerLoan’s prototype provides documentation on how to set up the prototype for further development or contributions. The following handouts and what they document is delivered alongside MakerLoan:

- README.md: Installation, configuration, running and testing the MakerLoan prototype, setting up the database, demo accounts, technical guidance for future developers and contributors.
- DEMO.md: A step-by-step demonstration of all 15 requirements, including setting up, account credentials, user actions and their expected results.
- PERMISSIONS.md: Dictates the permissions for each role, which endpoints it may access, and restrictions on sensitive information and or operations.
- TRACEABILITY.md: Links requirements to each interface page, endpoint and test. For validation purposes

### 2.7 Assumptions and Dependencies

The requirements derived from the case study are based on some assumptions on how the university and technology of the makerspace work.

The assumptions are as follows:

- A01 University IDs are unique and can be used to identify individuals.
- A02 Loan desk workers consistently record equipment check-outs and returns through MakerLoan.
- A03 Safety officers maintain accurate and up-to-date records of completed safety training.
- A04 Borrowers have access to an internet-connected device.
- A05 Existing equipment records are accurate and complete.
- A06 The university's existing infrastructure can handle hosting MakerLoan.

## 3. External Interface Requirements

### 3.1 User Interfaces

MakerLoan provides a web interface through which users will interact and interact with the system for the borrowing lifecycle. Each webpage consists of a shared page layout built from a header, a navigation sidebar, and the main page content. For signed-in users, inside the header will be the university ID and the role of the user. Additional features on the header include a sign-out button and the notifications tab. The navigation sidebar displays the functions available to the user based on his/her permissions and role.

The notifications tab displays updates on request decisions, reminders on borrowed items’ deadlines, and any overdue notices.

The equipment catalogue will show the item names, category, status of the item, and a filter control to search by name or filter by category or status.

The borrowing interface will be available only to authenticated borrowers. They will be prompted to specify the start of the borrowing period and the end of the borrowing period alongside the maximum borrowing period allowed.

The “My requests” interface will display the user’s borrow requests and their current decisions.

The “My fines” interface will display overdue fines and the resulting restriction on opening new borrow requests.

The per role differences in interface are as follows:

- Loan desk workers:  interfaces will allow them to review requests, approve or deny each request, and to record equipment check-outs or returns against a borrowing university ID. The “Requst-Review” interface will show the equipment, borrower, period borrowed for, and the request status. In the case of a denial, they will be prompted for a reason.
- Safety Officers: interfaces will provide them with a search functionality on university IDs, an equipment selection control, the borrowing user’s training status if any, and a control to record any completed training.
- IT Admins: interface will allow finding staff accounts and registering permitted roles.

### 3.2 Hardware Interfaces

MakerLoan is accessible from any standard browser connected to internet, assuming the application is reachable from a hosting server. Any user input is from the device’s normal input methods such as keyboard, touchscreen, or voice controlled.

MakerLoan can be further expanded into tracking GPS locations on items to ensure items don’t get lost, however live readings from a physical GPS device are not in the MakerLoan scope. A direct interface to location trackers was not built.

The makerspace is responsible for providing the server environment and network connection for hosting the MakerLoan web application, and its database. Server capacity should be managed by the university and the number of expected users at a time.


### 3.3 Software Interfaces

MakerLoan’s prototype is built using a Next.js web interface, a NestJS backend API, and a MongoDB database that is interacted with using an Object Relational Mapping library (Mongoose).

The web interface (frontend) interacts with the NestJS backend using HTTP requests and JSON responses that are parsed and displayed to the user seamlessly. Authentication requests attach a university ID and password during sign up, then an access token is returned to the user’s browser and attached at later requests.

Equipment queries return item IDs, names, category, status, and any borrowing limits or safety requirements. Borrow requests sent the backend must include the ID, and the borrowing period (start and end dates). The backend will then check the automatically attached token and derive the university ID borrowing, and thus the identity of the user.

The database layer stores user accounts, equipment, requests, loans, fines, safety-training records, notifications, and any simulated email messages in the case of a prototype. Currently, the prototype spins up a local instance of MongoDB. However, a deployment can be configured as described in setup instructions in the handout.

### 3.4 Communications Interfaces

MakerLoan communications are separated into two. The front and backend which communicate to each other using HTTP methods. They can each be deployed on whatever address the makerspace decrees, but they must be aware of each other.

Message exchanges between both ends use JSON for any structured data. Any protected routes that should not be accessible to users not signed in require an authorization header containing the access token given during sign in.

Dates used are in the format of YYYY-MM-DD values interpreted in UTC. Stored event timestamps are exchanged in the ISO-formatted date-time values. Any requests’ input must be validated and sanitized.


## 4. System Features

### 4.1 Authentication and Identity

#### 4.1.1 Description and Priority

Authentication and Identity is the core of MakerLoan and provides necessary information and mechanisms with which users of MakerLoad and their access is logged. This feature ensures accountability and non-refudiation for borrowing and is what allows role-based permissions to function.

#### 4.1.2 Stimulus/Response Sequences

| Stimulus/Use Case | Response |
| --- | --- |
| A user attempts to register. | The system checks whether the supplied ID belongs to a permitted ID type. |
| A user supplies an unsupported ID type. | The system rejects the registration attempt. |
| An IT administrator assigns a role to a registered staff member. | The system associates the selectedrole with the user. |
| A user attempts to access a restricted function. | The system evaluates the user's permissions and grants or denies access accordingly. |
| An authenticated user submits a reservation or borrowing request. | The system associates the request with the user's university ID. |

#### 4.1.3 Functional Requirements

R02: The system shall associate every reservation and borrowing request with the university ID of the authenticated user submitting the request

R04: The system shall allow IT admins to assign a role defined in table P5 to registered users possessing a staff role in the university. Users without an assigned role default to the student role.

### 4.2 Item Tracking

#### 4.2.1 Description and Priority

Item Tracking allows maintenance and communicating of the status of equipment within the makerspace. The feature supports equipment traceability and establishes accountability for equipment during the borrowing process.

#### 4.2.2 Stimulus/Response Sequences

| Stimulus/Use Case | Response |
| --- | --- |
| A user accesses an equipment item. | The system displays its current status. |
| A user accesses an item's details page. | The system indicates whether safety training is required. |
| A loan desk worker records an equipment check-out. | The system associates the check-out with the borrower's university ID and updates the item's status. |
| A loan desk worker records an equipment return. | The system records the return and updates the item's status. |
| A user accesses an equipment item. | The system displays its current status. |

#### 4.2.3 Functional Requirements

R05: The system shall allow loan desk workers to record equipment check-outs and returns against the borrower’s university ID and update the corresponding equipment status.

R06: The system shall display the current status of each equipment item to users in accordance with the equipment statuses defined in P2

R07: The system shall indicate on each item’s details page whether completion of a safety briefing is required to borrow the item.

### 4.3 Inventory Management

#### 4.3.1 Description and Priority

Inventory Management provides borrowers and loan workers with the functionality and details necessary to request and allocate equipment respectfully, all while enforcing applicable borrowing period restrictions.

#### 4.3.2 Stimulus/Response Sequences

| Stimulus/Use Case | Response |
| --- | --- |
| A borrower submits a request for available equipment. | The system evaluates the requested borrowing period. |
| The requested borrowing period exceeds the item's permitted maximum. | The system rejects the borrowing request. |
| A loan desk worker approves a borrowing request. | The system records the approval and notifies the borrower. |
| A loan desk worker rejects a borrowing request. | The system records the rejection and notifies the borrower. |
| An equipment check-out or return is processed. | The system reflects the updated equipment information within the specified time limit. |

#### 4.3.3 Functional Requirements

R08: The system shall allow borrowers to request available equipment for a borrowing period not exceeding the maximum borrowing period associated with the requested item.

R10: The system shall allow loan desk workers to approve or reject borrowing requests and shall notify the respective borrowers of the decision.

### 4.4 Overdue Handling

#### 4.4.1 Description and Priority

Overdue Handling is concerned with monitoring equipment return deadlines, notifying users of approaching deadlines, and enforcing overdue policies dictated by the university. The feature’s goal is to reduce instances of overdue/lost equipment while minimizing the need for manual follow up.

#### 4.4.2 Stimulus/Response Sequences

| Stimulus/Use Case | Response |
| --- | --- |
| An active loan reaches a reminder interval defined in P3. | The system sends a return reminder to the borrower. |
| The return deadline passes without the equipment being returned. | The system identifies the equipment as overdue. |
| Equipment becomes overdue. | The system calculates the applicable overdue fine according to P4. |
| A borrower subject to overdue restrictions submits a new request. | The system rejects the request. |
| The borrower's outstanding fine payment is recorded. | The system removes the associated borrowing restriction. |

#### 4.4.3 Functional Requirements

R11: The system shall send return reminders to borrowers at each reminder interval defined in P3 before the equipment return deadline.

R12: The system shall identify equipment that has not been returned by its designated deadline as overdue and prevent the responsible borrower from submitting new borrowing requests until the corresponding fine payment has been recorded.

R13: The system shall calculate overdue fines in accordance with the fine timetable defined in P4.

### 4.5 Safety Compliance

#### 4.5.1 Description and Priority

Safety Compliance is the entire foundation of MakerLoan. It provides functionality to maintain records of completed safety training and regulate access to safety-relevant equipment. It supports makerspace’s safety objectives by easing the process of checking for safety prerequisites before borrowing.

#### 4.5.2 Stimulus/Response Sequences

| Stimulus/Use Case | Response |
| --- | --- |
| A safety officer records a user's completed safety training. | The system associates the training record with the respective user. |
| A borrower requests equipment requiring safety training. | The system checks the borrower's recorded safety training. |
| The borrower possesses the required safety training record. | The system permits the request to proceed, subject to other applicable borrowing restrictions. |
| The borrower does not possess the required safety training record. | The system rejects the borrowing request. |
| A safety officer records a user's completed safety training. | The system associates the training record with the respective user. |

#### 4.5.3 Functional Requirements

R14: The system shall allow safety officers to record completed safety training against a user’s identity

R15: The system shall reject borrowing requests for equipment requiring safety training when the requesting borrower does not possess a corresponding safety training record.

## 5. Other Nonfunctional Requirements

### 5.1 Performance Requirements

MakerLoan is only effective on accurate data on equipment availability. Delays in updating equipment records will result in borrowers submitting on outdated information, failing the goal of MakerLoan and harming user experience.

R09: The system shall update an item’s details page within five seconds of processing a check-out or return.

### 5.2 Safety Requirements

The safety requirements of MakerLoan concern preventing equipment misuse and wrongful borrowing when missing training.

The system enforces the makerspace’s safety policies by restricting safety-relevant equipment to individuals who have completed the required safety training only.

The functional requirements of this system are under Section 4.5

### 5.3 Security Requirements

The security requirements of MakerLoan concern identifying borrowers and achieving non-refudiation. All while preventing unauthorized access to system functionalities.

R01: The system shall permit user registration only with an identification type specified in P1.

R03: The system shall deny any attempt to access or execute functionality for which the requesting user does not possess the required permissions, as defined in P5 and the permissions handout.

### 5.4 Software Quality Attributes

MakerLoan will be used by different student and staffs with different backgrounds and tech literacy. Therefore, an important attribute that the MakerLoan system must achieve is usability. Other attributes required are included:

- Usability: Interaction with the system by users of different levels of technical expertise must be natural and easy to understand
- Reliability: Equipment and borrow records are accurate to the state of makerspace’s inventory
- Maintainability: Documentation and Code Paradigms must be maintainable and iterative
- Extensibility: Additional functions and requirements exist in the product backlog

### 5.5 Business Rules

MakerLoan comes secondary to existing organizational policies and how the university works. The following business rules exist by the university, not MakerLoan:

- Equipment borrowing is restricted to students and staff of the university
- Equipment designated for internal use may only be used within the makerspace and must not be taken home.
- Equipment check-outs and returns are handled by student assistants operating the loan desk
- Equipment that requires safety training can only be used by users who have completed the matching training

## 6. Other Requirements

The following backlog includes additional requirements that were ultimately opted out for the MakerLoan project as bonus or backlog requirements. These are included in this document for future considerations in further development.

| ID | Capability | Description and current scope |
| --- | --- | --- |
| B01 | Equipment import | Allow authorized staff to import equipment records from CSV or XLSX files using a defined template, with validation and rejection of invalid rows. |
| B02 | Lecture reservations | Allow lecturers to reserve a quantity of equipment for a lecture date, with priority over ordinary requests for the same date. |
| B03 | Equipment location-of-use restrictions | Allow Loan Desk workers to specify whether equipment may be taken home or must remain within the makerspace. |
| B04 | Financial reporting | Allow budget owners and finance personnel to generate reports of equipment costs and fines collected between selected dates. |
| B05 | Fine payment records | Allow authorized finance personnel and budget owners to record a fine payment’s amount, currency and date. |

## Appendix A: Glossary

<Define all the terms necessary to properly interpret the SRS, including acronyms and abbreviations. You may wish to build a separate glossary that spans multiple projects or the entire organization, and just include terms specific to a single project in each SRS.>

## Appendix B: Analysis Models

<Optionally, include any pertinent analysis models, such as data flow diagrams, class diagrams, state-transition diagrams, or entity-relationship diagrams.>

![PLACEHOLDER IMAGE](03-Conceptual-ERD.png)

## Appendix C: To Be Determined List
