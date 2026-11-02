# **1 Overview and Objectives** 

In today’s rapidly evolving scientific fields, the potential to uncover significant insights from complex, highdimensional data is greater than ever, yet it presents unprecedented challenges [1–3]. As the variety, volume, and complexity of scientific data continue to surge across spatial, temporal, and relational dimensions ( _i.e.,_ big data [4–6]), the task of extracting meaningful information has become both increasingly promising and daunting [7–16]. Currently, scientific research predominantly depends on two-dimensional (2D) displays and time-based animations to visualize observations, simulations, and forecasts [17–19]. Existing visualization tools ( _e.g.,_ VisIt [20, 21], Tecplot [22], and VAPOR [23]) offer advanced volumetric rendering, but they still flatten 3D data onto a 2D screen for viewing from a single, fixed perspective, _limiting their ability to provide a truly interactive and engaging exploration_ of compound, high-dimensional scientific data. 

In this project, we aim to scope and plan for an open-source ecosystem (OSE), dubbed OpenCIVAN, that facilitates domain experts from different geographical locations to team up in a _networked collaborative_ environment, making complex data more accessible and actionable by enabling a deeper understanding of multifaceted problems through _real-time, immersive, and interactive_ visualization and analytics. This project holds significant national and societal importance by advancing how data is understood, shared, and utilized across various critical sectors, particularly in fields such as education, healthcare, climate science, and manufacturing. For example, by supporting remote collaboration and interactive learning, OpenCIVAN can revolutionize how educational institutions teach intricate subjects, making sophisticated concepts more tangible for students [24–26]. In industry, the ability to collaborate in an immersive environment can lead to efficient and innovative solutions in areas such as product design, manufacturing, and urban planning [27–29]. Moreover, OpenCIVAN ’s potential for collaborative data analysis can support informed public policy decisions, especially in response to pressing issues such as natural disasters and public health emergencies [30, 31]. The support from the National Science Foundation (NSF) will be a critical catalyst for establishing an OSE for OpenCIVAN, by _facilitating the creation of a robust, open community of contributors_ . The endorsement of NSF will also enhance visibility and attract additional partners and collaborators, accelerating the growth of OpenCIVAN and fostering a sustainable, impactful OSE. 

## **1.1 Overview of Proposed Efforts and Intellectual Merit** 

Built on top of ParaView [32,33], an open-source data analysis and visualization application with _∼_ 100,000 downloads annually, OpenCIVAN leverages immersive technologies such as augmented, virtual, and mixed reality (AR/VR/MR), collectively referred to as extended reality (XR) [34,35], to enable users from different locations to interact with complex datasets and models as if they were in the same physical environment, making it possible to visualize and analyze data collaboratively in ways that traditional 2D interfaces cannot support [36, 37]. This will drive innovation and efficiency in fields where data visualization and realtime collaboration are critical. However, there is currently no OSE in this area, which motivates us to address this critical gap. The intellectual merit of OpenCIVAN includes: (1) _Advancing Visualization Techniques_ : OpenCIVAN will introduce novel methods for immersive, multi-dimensional data visualization, pushing the boundaries of how complicated data can be explored and understood. (2) _Fostering Collaboration and Innovation_ : OpenCIVAN will facilitate real-time, collaborative analysis and decision-making across geographically distributed researchers, enabling dynamic and effective problem-solving. (3) _Boosting Networked Computing_ : OpenCIVAN will integrate cloud-based resources and high-performance computing (HPC) into a cohesive data visualization and analytics system, advancing the state-of-the-art in networked computing. 

## **1.2 Transition into a Sustainable and Robust OSE** 

Our plan to transition OpenCIVAN into a sustainable and robust OSE includes the following. (1) We will foster a strong and active community of contributors by creating clear and handy documentation, offering regular webinars, and establishing mentorship programs to onboard new users and developers. (2) We plan to engage with academic institutions, industry partners, and government agencies to attract a diverse group of contributors, ensuring that the OpenCIVAN OSE remains vibrant and innovative. (3) We will implement governance structures that include an advisory board, which can provide direction and guide the project’s evolution over time. (4) We will secure long-term funding and resources through a combination of grants ( _e.g.,_ NSF POSE Phase II and NSF Cyberinfrastructure for Sustained Scientific Innovation program), partnerships with industry, and possibly even offering paid services or enterprise versions of OpenCIVAN. 

# **2 Context of the Open-Source Ecosystem** 

## **2.1 Existing Open-source Research Product** 

We plan to build the OpenCIVAN OSE by leveraging the XR Interface plugin [38] and the CAVE (cave automatic virtual environments) Interaction plugin [39] in ParaView, an open-source multiple-platform tool for interactive, scientific visualization and analytics [32, 33]. The absence of standardized immersive visualization software has posed a significant hurdle, making it difficult for new users to adopt immersive visualization technologies. Each project typically requires extensive custom development for both visualization and immersive features. With the introduction of the above two plugins for ParaView, immersive visualization and analytics will become more accessible, enabling the scientific research community to easily integrate and utilize immersive capabilities in various projects, as shown in Figure 1. Besides the organizations who offered us letters of collaboration (see attached), the two plugins have been used by numerous other research teams, for example, at the University of Wisconsin, the University of Maryland Baltimore County, Carnegie Science Center, Idaho National Lab, Leibniz Supercomputing Centre (LRZ), Medizinische Hochschule Hannover, and Czech Academy of Sciences. 

ParaView has an active user base as evidenced by two sources, downloads and community forum activities. Since its inception, ParaView has been downloaded nearly 3 million times from its official website [33]. That number does not include ParaView built and installed through other means, such as Linux package managers, Spack, custom builds at high-performance computing centers, _etc._ This means the actual number of installations is higher than the download count that we can monitor. ParaView’s community forum [40] sees regular activities, averaging 11 daily active users and 58 new contributors per month (as of August 2024). We estimate the number of ParFigure 1: Immersive visualization aView users actively using the XR Interface plugin to be smaller but of NIST’s HPC systems when runstill substantial, around a few hundred. The widespread availability ning scientific applications. of head-mounted displays, such as Apple Vision Pro, Meta Quest 3, and HTC VIVE, and ParaView’s support for industry-standard OpenXR [41], make this pathway to using XR with ParaView accessible to a wide community of users. The number of immersive multi-wall CAVE displays installed in the U.S. is still small, which we estimate to be around 300. ParaView’s CAVE Interaction plugin can currently support immersive visualization at these installations with proper configuration and setup. As shown in Figure 2, our ongoing development to improve the two plugins’ usability will make them even more accessible. 

## **2.2 Current Status and Development Model** 

The team is currently enhancing the immersive features offered by the two ParaView plugins ( _e.g.,_ adding the support of Apple Vision Pro). We are also improving the collaborative features available in ParaView, which does not allow synchronous modifications of visualized data yet. More specifically, the team has analyzed the user experience of the two plugins [42] and is collecting more design requirements via user interviews, targeting the HPC and space weather research communities. Moreover, to better utilize cloud resources with HPC capabilities Figure 2: Collaborative scientific for handling extremely large-scale datasets and facilitate cross-platform data visualization in a 3-side CAVE deployment, we are building the collaborative features on top of Weband with an HMD. XR [43], by leveraging advanced acceleration techniques such as WebAssembly [44] and WebGPU [45]. 

Figure 2: Collaborative scientific data visualization in a 3-side CAVE and with an HMD. 

The development of OpenCIVAN will be facilitated by ParaView’s existing well-organized GitLab repository [46] where developers can access the codebase, submit issues, and propose changes. It encourages active participation through pull requests and code reviews. Our development model (§5) will follow a git feature branch workflow where new features and bug fixes are developed in a branch of the mainline development branch. Code changes will be reviewed and tested against a set of over 2,000 regression tests. After several rounds of revision, when reviewers approve the changes and automated testing reveals no regressions, the feature branch will be integrated into the mainline branch. Automated testing will be exe- 

cuted again to identify any issues missed by testing the mainline development branch, such as unexpected interactions between feature branches that are developed in the same time frame. 

The key software components of OpenCIVAN are presently integrated into ParaView as plugins. However, we plan to _loosen that coupling in the future to support more diverse and collaborative applications_ , for example, SlicerVirtual-Reality developed by the Children’s Hospital of Philadelphia (see attached letter), Immersive Analytics Toolkit (IATK) [47], and Vrui VR Toolkit [48]. In the current design, ParaView acts largely as a data processing and geometry source, and we export those elements for rendering in its plugins. This model is how ParaView works internally now with data processing handled by one part of the architecture and rendering by another. This is why we have chosen to employ ParaView as a geometry server to feed data to XR and CAVE display software networked into a collaborative environment. 

Creating an OSE for OpenCIVAN is a strategic enhancement that builds on the strengths of our experiences with ParaView. The introduction of the two plugins addresses the rapidly evolving demands of immersive and collaborative visualization and analytics, which are increasingly critical in fields such as scientific research, engineering, and complex data analysis. Moreover, the creation of OpenCIVAN OSE, focused primarily on XR and CAVE users and developers, will further support the growth and development of the broader ParaView community. 

## **2.3 Novelty and Problems Being Addressed** 

OpenCIVAN addresses several pressing problems in data visualization and analytics. Traditional data visualization methods struggle with the growing complexity and volume of modern datasets, often leading to information overload and analysis paralysis. By providing a platform that supports immersive visualization, OpenCIVAN aims to mitigate these challenges, enabling users to intuitively navigate and analyze data. Moreover, the lack of effective tools for remote collaboration hinders the efficiency and innovation of geographically dispersed teams. OpenCIVAN directly addresses this issue by creating a shared space where users can collaborate seamlessly in real-time, breaking down the barriers of distance and fostering more effective teamwork. Evidence from our early prototypes indicates that _such immersive and collaborative environments can lead to significant improvements_ in both the efficiency and quality of scientific research. 

The novelty of establishing an OSE for OpenCIVAN lies in its ability to _integrate immersive, interactive visualization and analytics technologies with real-time collaboration tools_ , significantly enhancing users’ ability to identify patterns, anomalies, and insights in intricate datasets [25–29,49–51]. The open-source nature of OpenCIVAN further enhances its novelty by fostering a collaborative development model, enabling a wide range of contributors to innovate upon the platform. 

## **2.4 Challenges, Long-Term Vision, and Guiding Principles** 

Establishing an OSE for OpenCIVAN faces several challenges. One significant hurdle is addressing the varying skill levels of users and developers, which requires comprehensive documentation, training, and support to promote an inclusive and productive community. Moreover, ensuring interoperability and integration across diverse technologies such as AR, VR, and MR is challenging and requires standardized protocols ( _e.g.,_ OpenXR [41]) and frameworks. Lastly, sustaining community engagement and contributions is crucial to the OpenCIVAN OSE, necessitating resilient governance structures, clear contribution guidelines, and incentives for participation. The long-term vision of our OpenCIVAN OSE is to _create a universally accessible, robust, and immersive platform that empowers researchers, educators, and industry professionals to collaboratively advance scientific discovery and technological innovation_ . Our guiding principles include (1) _openness_ , ensuring that all tools and resources are freely available and easily accessible; (2) _inclusivity_ , nurturing a diverse community of developers and users; (3) _sustainability_ , securing continuous support and development through community engagement and strategic funding; and (4) _transparency_ , maintaining clear and open communication about governance, development processes, and data usage to build trust. 

## **2.5 National/Societal Needs and Broader Impacts** 

Establishing an OSE for OpenCIVAN addresses critical societal needs by _democratizing access to advanced collaborative visualization and analytics tools_ . Currently, the complexity of these tools creates barriers for many researchers, educators, and professionals, particularly in underrepresented or resource-limited communities (see the attached letter from Southern University and A&M College, one of the historically black colleges and universities). An open-source approach removes these barriers, enabling a wider array of 

stakeholders to engage in cutting-edge scientific activities. Moreover, OpenCIVAN stimulates a culture of collaboration and knowledge sharing that is essential for addressing interdisciplinary problems. 

The broader impacts of our OpenCIVAN OSE are far-reaching (§8). By providing an open platform for researchers and developers, OpenCIVAN _enhances the quality and reproducibility of scientific research and accelerates innovation_ by allowing ideas to be tested and improved upon collaboratively. This collective approach not only drives technological advancements but also ensures that solutions are vigorous and widely applicable. Additionally, our OpenCIVAN OSE _supports educational initiatives_ by providing students and educators with access to state-of-the-art tools, thereby preparing the next generation of scientists and engineers to tackle future challenges (see the attached letters from the University of California San Diego – UCSD – and the University of Minnesota Twin Cities – UMN). 

## **2.6 PIs’ Qualifications** 

To scope and plan for the OpenCIVAN OSE, PI Bo Han from George Mason University (GMU) has assembled a multidisciplinary team of investigators including Songqing Chen from GMU, Cory Quammen from Kitware Inc. (one of the main drivers behind ParaView), Gregory Abram from the Texas Advanced Computing Center (TACC) of the University of Texas at Austin (UTexas), James Ahrens (unpaid collaborator) from the Los Alamos National Laboratory (LANL), and Simon Su (unpaid collaborator) from the National Institute of Standards and Technology (NIST). **Han** has conducted relevant work on mobile immersive computing, immersive content delivery, and edge computing. He holds 60+ U.S. patents and has published 100+ papers in conferences such as ACM MobiCom, MobiSys, IMC, CHI, USENIX NSDI, and IEEE VR. He received the Best Paper Awards from ACM CoNEXT 2016 and IEEE MetaBuild 2022. He is the co-founder of the ACM SIGCOMM 5G-MeMU Workshop and ACM MobiCom ImmerCom Workshop. **Chen** ’s research focuses on the design, analysis, and implementation of algorithms and experimental systems in the distributed and networking environment. He served as chair of the IEEE Computer Society Technical Community on the Internet. His 150+ conference and journal publications include recent works on VR and spatial computing. **Quammen** is a Technical Leader on the Scientific Computing team at Kitware, Inc., where he heads the development of ParaView and ParaView-based applications. He regularly gives technical presentations on ParaView capabilities at conferences and meetings. His scientific visualization expertise has contributed to 13 publications across several disparate areas of science. **Abram** ’s research expertise lies in the visualization of scientific HPC application data. He has developed technology for linking applications on distributedmemory supercomputers to visualization programs so that the progress of the HPC application can be observed and modified in real time. **Ahrens** is a senior scientist at the Los Alamos National Laboratory and the director of its Information Science and Technology Institute. He is the founder/design lead of ParaView. His primary research interests are visualization, computer graphics, data science, and HPC. He is the author of over 140 peer-reviewed papers. **Su** is a computer scientist at the High Performance Research Computing and Visualization Group at NIST. He provides strong expertise in data visualization and analytics. His recent work incorporates immersive visualization into ParaView, which lays the foundation for OpenCIVAN. The team has published a research paper on their initial exploration of this project [42]. 

# **3 Ecosystem Discovery** 

**Methods to Evaluate and Justify Need for** OpenCIVAN **OSE** : We will explore the following strategies to assess and validate the need for establishing an OSE for OpenCIVAN. We will _conduct surveys and interviews_ with potential users to assess their needs and gather insights on their current challenges, requirements, and expectations for collaborative and immersive visualization and analytics. We will also _engage with early adopters and beta testers_ to collect feedback on prototypes and initial versions of OpenCIVAN ( _i.e.,_ the XR Interface plugin and the CAVE Interaction plugin of ParaView) and use the feedback to refine the system and address specific pain points. Moreover, we will _expand our existing collaborations_ with academic institutions ( _e.g.,_ UCSD and UMN), research organizations ( _e.g.,_ LRZ), government agencies ( _e.g.,_ NIST), and industry partners to leverage their expertise and resources to validate the need for the OpenCIVAN OSE and gain broader support. Co-PI **Chen** will lead the ecosystem-discovery efforts of OpenCIVAN. 

**Why is an OSE the Right Approach for** OpenCIVAN **?** We believe creating an OSE is the ideal strategy for OpenCIVAN for the following reasons. (1) _Accessibility and Inclusivity_ : An OSE for OpenCIVAN will make cutting-edge technology accessible to a wider audience, including underrepresented institutions that may 

lack the resources to invest in proprietary solutions. This inclusivity enables more researchers to contribute to and benefit from OpenCIVAN. (2) _Transparency and Trust_ : Our OpenCIVAN OSE will operate with a high level of transparency, as the codebase is publicly available for review and audit. This transparency builds trust among users, as they can verify the integrity and security of the software. (3) _Cost Effectiveness_ : Adopting an open-source approach for OpenCIVAN reduces the financial barriers associated with proprietary software, as users can access, modify, and deploy our software without licensing fees. 

**Methods to Identify Potential Users of** OpenCIVAN: We will discover prospective users with the following strategies. (1) _Academic and Research Institutions_ : We will conduct a comprehensive review of academic publications to identify researchers and institutions actively working on data visualization and analytics. (2) _Surveys and Questionnaires_ : We will design and distribute surveys and questionnaires to academic institutions, industry professionals, and government agencies to gather information about their interests and needs related to data visualization and analytics. (3) _Social Media and Marketing_ : We plan to use targeted social media campaigns to reach researchers and professionals who are potentially interested in OpenCIVAN, and publish articles, whitepapers, and case studies to attract prospective users from diverse fields. 

# **4 Organization and Governance** 

**Organizational, Coordination, and Governance Models** : A well-defined governance model is essential for maintaining the organizational structure of the OpenCIVAN OSE. We will establish transparent governance to help in resolving conflicts, making strategic decisions, and ensuring that all voices are heard and considered. To effectively manage the OpenCIVAN OSE, we will employ a _hybrid organizational and governance model_ , combining elements of meritocracy and formal structure to balance community-driven development with strategic oversight. A core team of maintainers and committers, selected based on their contributions and expertise and led by Co-PI **Quammen** , would be responsible for making key technical decisions, reviewing code, and ensuring project quality. Decision-making would be guided by consensus where possible, with the core team intervening when necessary to resolve conflicts and ensure project direction aligns with the long-term goals of OpenCIVAN. We will facilitate coordination within the OpenCIVAN OSE through effective communication channels ( _e.g.,_ mailing lists and regular virtual meetings), fostering an inclusive environment. We will create a clear code of conduct and contribution guidelines to help maintain a respectful and collaborative community. We will release the open-source OpenCIVAN software under a BSD 3-Clause permissive free software license (the same as ParaView), balancing the need for wide adoption with the protection of intellectual property. We plan to form an _advisory board_ , led by our (unpaid) collaborator **Ahrens** , to further enhance and guide the governance of the OpenCIVAN OSE. 

**Methods for Sustaining Organizational Structure** : We plan to maintain the organizational structure of our OpenCIVAN OSE with the following strategies. (1) _Building a Strong Community Culture_ : Encouraging a strong, positive community culture is essential for the sustainability of an OSE. We will create a supportive and engaging environment by hosting regular community-building activities, such as social events, teambuilding exercises, and public recognition of contributions to strengthen the bonds within the community. (2) _Assessing and Evaluating Long-term Success_ (§7): We plan to measure our development methodology with metrics such as the frequency of updates and improvements made by developers, as well as the resolution time for reported issues. For onboarding mechanisms, we will employ metrics such as the average time for new developers to make their first significant contribution and their retention rate over time. (3) _Securing Funding and Resources_ : Sustaining an OSE often requires financial support for hosting services, development tools, and possibly rewarding core developers. Besides applying for a Phase II grant of the NSF POSE program and other grants, we plan to establish partnerships with academic institutions, industry stakeholders, and non-profit organizations to bring in financial and in-kind support. 

# **5 Continuous Development, Integration, Testing, and Deployment** 

**Development.** Currently based on two plugins of ParaView, OpenCIVAN’s development model will follow ParaView’s git feature branch workflow where new features and bug fixes are developed in a branch based off the mainline branch. This development process is facilitated by the GitLab software development platform, which caters to the branchy git workflow [46]. Developers contribute code by creating a merge request on GitLab which consists of code changes in their feature branch. These changes are reviewed by 

senior developers. After several rounds of revision, when reviewers approve the changes and automated testing reveals no regressions, the feature branch is integrated into the mainline branch. **Integration.** Before feature and bug-fix branches can be merged into the mainline branch, successful continuous integration testing must occur by passing ParaView’s approximately 2,000 regression tests. Integration testing is run again after changes are merged to identify any issues missed by testing only the development branch. For example, unexpected interactions between independent feature branches that are developed concurrently and pass all regression tests by themselves may be revealed during testing of the mainline branch after all changes have been merged. 

**Testing.** Testing of OpenCIVAN will follow existing regression test types in ParaView. These include (1) user interface-based testing where interactions in the user interface that are recorded as events in an XMLbased format are replayed, and (2) Python scripts with functions from ParaView’s Python layer that are executed. Most tests check screenshots generated from the tested version of ParaView against baseline images that contain correct results from the actions described in the test, but some also check the values of GUI elements or perform checks using Python code to ensure that operations produce expected nongraphical results. The testing of OpenCIVAN will consist of these two types of tests that will be run as part of ParaView’s continuous integration testing. 

**Deployment.** Deploying changes in OpenCIVAN will rely on ParaView’s existing deployment mechanisms. These include the ParaView superbuild project for building ParaView and all its dependencies from source code, pre-built binary files for different operating systems provided for download at the official website of ParaView [33], Linux package manager distributions, and Spack. 

# **6 Community Building** 

## **6.1 Required Research and Development Capabilities** 

To effectively contribute to the OpenCIVAN OSE, developers should possess a diverse set of research and development capabilities. (1) _Software Development_ : In general, potential developers of OpenCIVAN should be proficient in not only compiled languages such as C/C++ for performance-critical components but also languages commonly used for data science and visualization ( _e.g.,_ Python, R, and JavaScript). Moreover, they should be familiar with version control systems ( _e.g.,_ Git) and software development methodologies ( _e.g.,_ Agile [52] and DevOps [53]) and understand continuous integration and continuous deployment (CI/CD) pipelines. (2) _Network & Systems Engineering_ : To make OpenCIVAN a collaborative platform, potential developers should understand network protocols and adaptive networking techniques to optimize data transfer, bear skills in designing and managing distributed systems for real-time data streaming and processing, and comprehend data security and privacy principles. (3) _Visualization & User Interface Design_ : To make OpenCIVAN an immersive platform, potential developers should be able to create effective and insightful visual representations of data with visualization libraries and tools, design intuitive and user-friendly interfaces, and develop immersive visualization applications with XR technologies. 

## **6.2 Mechanisms for Community Engagement** 

To engage and sustain a thriving OpenCIVAN community, we will implement a variety of activities and mechanisms. Co-PI **Abram** will lead the community-building efforts of OpenCIVAN. (1) _Workshops and Networking Events_ : We have been organizing the ImmerCom [54] workshop co-located with ACM MobiCom and the IVL [55] workshop co-located with IEEE VR. In their future editions, we plan to include items in the call for papers about tools and technologies related to OpenCIVAN. We have also organized virtual hackathons and webinars related to OpenCIVAN over the last several years. We plan to organize workshops, for example, co-located with the ACM/IEEE Supercomputing Conference (SC) and the annual Fall meeting of the American Geophysical Union that bring together domain experts to discuss their unique data challenges and how OpenCIVAN can be tailored to meet their needs. (2) _Hackathons and Competitions_ : We will host hackathons at George Mason University where participants are challenged to develop innovative solutions with OpenCIVAN. Themes can include real-time data visualization, collaborative analysis tools, and immersive interfaces. We plan to launch competitions that challenge OpenCIVAN developers to design new algorithms for data analysis, network adaptation, or visualization. (3) _Educational Programs and Forums_ : We will continue our efforts of offering regular webinars and online tutorials [56] that provide in-depth train- 

ing on OpenCIVAN. We will develop comprehensive documentation and user guides to help new users get started and to support developers in contributing effectively. We have created an online forum [40] where users and developers can ask questions, share knowledge, and collaborate on projects. (4) _Recognition and Incentives_ : We plan to acknowledge and reward active contributors, including both developers and community users, through recognition programs, such as featuring their work in newsletters, offering badges, or highlighting their contributions on the project website. 

# **7 Evaluation Plan and Metrics of Success** 

Our evaluation plan will encompass both quantitative and qualitative metrics. The evaluation of OpenCIVAN will be coordinated by our (unpaid) collaborator **Su** . Initially, quantitative success metrics will include the number of active contributors, the frequency of code commits, and the volume of feature enhancements and bug fixes. We will track user adoption rates across different sectors ( _e.g.,_ academia, industry, and government), alongside the number of software downloads and deployments. Additionally, we will monitor metrics such as the growth of the user base, participation in community discussions, and the diversity of applications developed on OpenCIVAN. These metrics will provide a comprehensive overview of the OpenCIVAN OSE’s reach and technical progress. Qualitative metrics will involve gathering user feedback through surveys, interviews, and community forums to assess the usability, performance, and impact of OpenCIVAN. We will evaluate the quality of documentation, user guides, and support resources based on user satisfaction and feedback. We will also measure the impact on research and innovation by tracking citations of related academic publications, the number and scope of collaborative projects initiated through OpenCIVAN, and the tangible research outcomes facilitated by OpenCIVAN. We plan to conduct regular evaluations through community meetings, workshops, and user testing sessions, ensuring OpenCIVAN evolves in alignment with user needs and technological advancements. 

# **8 Broader Impacts** 

This initiative will contribute to the advancement of science and technology by enhancing education, addressing global challenges, democratizing access to advanced tools, and promoting open science. (1) _Enhancing Educational Opportunities_ : The availability of collaborative and immersive visualization and analytics tools such as OpenCIVAN will provide educators with new resources to enhance their teaching methods, contributing to workforce development. Students will gain hands-on experience with cutting-edge immersive technologies, preparing them for careers in STEM. PI **Han** mentored two undergraduate students in extending the XR Interface plugin of ParaView in Fall 2023. (2) _Environmental and Societal Impact_ : Collaborative and immersive analytics and visualization can contribute to addressing global challenges such as climate change, public health, and sustainable development. By enabling researchers to analyze complex datasets more effectively, OpenCIVAN will support efforts to understand and mitigate environmental impacts, improve healthcare outcomes ( _e.g.,_ see attached letter from the Children’s Hospital of Philadelphia), and promote sustainable practices. (3) _Democratizing Access to Advanced Tools_ : An open-source approach ensures that powerful tools such as OpenCIVAN are available to a wide range of users, including those in underrepresented institutions. This democratization of access will enable more researchers to participate in cutting-edge scientific endeavors and contribute to a more inclusive research community. (4) _Promoting Open Science and Reproducibility_ : By adopting an open-source model, our OpenCIVAN OSE will contribute to the principles of open science and reproducibility. Researchers will have access to the underlying code and methodologies, allowing them to reproduce results and build upon each other’s work. 

# **9 Results from Prior NSF Support** 

**Han** and **Chen** are the PIs of _Collaborative Research: CCRI: New: CoMIC: A Collaborative Mobile Immersive Computing Research Infrastructure for Multi-user XR_ (CNS-2235049, $1,500,000, 05/15/23–04/30/26). **Intellectual Merit** : This project develops a multi-user XR research infrastructure to empower a collaborative, visual-first, and hologram-based computing space and design a privacy-preserving, multi-site, and immersive communication framework. **Broader Impacts** : Han and Chen mentored four female Ph.D. students and several undergraduate and high-school students on this project. This project has resulted in eight published papers [57–64]. **Quammen** and **Abram** have not received awards from NSF in the past five years. 

# **References** 

- [1] D. Donoho, “High-dimensional data analysis: The curses and blessings of dimensionality,” pp. 1–32, American Mathematical Society, 2000. 

- [2] C. P. Chen and C.-Y. Zhang, “Data-intensive applications, challenges, techniques and technologies: A survey on Big Data,” _Information Sciences_ , vol. 275, pp. 314–347, 2014. 

- [3] V. Bol´on-Canedo, N. S´anchez-Maro˜no, and A. Alonso-Betanzos, “Recent advances and emerging challenges of feature selection in the context of big data,” _Knowledge-Based Systems_ , vol. 86, pp. 33–45, 2015. 

- [4] S. Sagiroglu and D. Sinanc, “Big data: A review,” in _Proceedings of International Conference on Collaboration Technologies and Systems (CTS)_ , 2013. 

- [5] J. Fan, F. Han, and H. Liu, “Challenges of Big Data analysis,” _National Science Review_ , vol. 1, no. 2, pp. 293–314, 2014. 

- [6] X. Wu, X. Zhu, G.-Q. Wu, and W. Ding, “Data mining with big data,” _IEEE Transactions on Knowledge and Data Engineering_ , vol. 26, no. 1, pp. 97–107, 2014. 

- [7] J. Wright and Y. Ma, _High-dimensional data analysis with low-dimensional models: Principles, computation, and applications_ . Cambridge: Cambridge University Press, 2022. 

- [8] S. Liu, D. Maljovec, B. Wang, P.-T. Bremer, and V. Pascucci, “Visualizing High-Dimensional Data: Advances in the Past Decade,” _IEEE Transactions on Visualization and Computer Graphics_ , vol. 23, no. 3, pp. 1249–1268, 2017. 

- [9] I. M. Johnstone and D. M. Titterington, “Statistical challenges of high-dimensional data,” _Philosophical Transactions of the Royal Society A: Mathematical, Physical and Engineering Sciences_ , vol. 367, no. 1906, pp. 4237–4253, 2009. 

- [10] J. Tang, J. Liu, M. Zhang, and Q. Mei, “Visualizing Large-Scale and High-Dimensional Data,” in _Proceedings of the 25th International Conference on World Wide Web_ , pp. 287–297, 2016. 

- [11] L. Ert¨oz, M. Steinbach, and V. Kumar, “Finding Clusters of Different Sizes, Shapes, and Densities in Noisy, High Dimensional Data,” in _Proceedings of the SIAM International Conference on Data Mining (SDM)_ , pp. 47–58, 2003. 

- [12] P. Bhlmann and S. van de Geer, _Statistics for High-Dimensional Data: Methods, Theory and Applications_ . Springer Publishing Company, 2013. 

- [13] Y. Saeys, S. Van Gassen, and B. N. Lambrecht, “Computational flow cytometry: helping to make sense of high-dimensional immunology data,” _Nature Reviews Immunology_ , vol. 16, no. 7, pp. 449–462, 2016. 

- [14] L. Parsons, E. Haque, and H. Liu, “Subspace Clustering for High Dimensional Data: A Review,” _SIGKDD Explor. Newsl._ , vol. 6, no. 1, pp. 90–105, 2004. 

- [15] D. C. Andreas Buja and D. F. Swayne, “Interactive High-Dimensional Data Visualization,” _Journal of Computational and Graphical Statistics_ , vol. 5, no. 1, pp. 78–99, 1996. 

- [16] C. C. Aggarwal and P. S. Yu, “Outlier Detection for High Dimensional Data,” in _Proceedings of the 2001 ACM SIGMOD International Conference on Management of Data_ , pp. 37–46, 2001. 

- [17] A. J. Pretorius, I. A. Khan, and R. J. Errington, “A Survey of Visualization for Live Cell Imaging,” _Computer Graphics Forum_ , vol. 36, no. 1, pp. 46–63, 2017. 

- [18] B. Preim and K. Lawonn, “A Survey of Visual Analytics for Public Health,” _Computer Graphics Forum_ , vol. 39, no. 1, pp. 543–580, 2020. 

- [19] N. Li, N. Sun, C. Cao, S. Hou, and Y. Gong, “Review on visualization technology in simulation training system for major natural disasters,” _National Hazards_ , vol. 112, pp. 1851–1882, 2022. 

- [20] “VisIt – Scalable, Open Source Visualization and Data Analytics from Laptop to LCF.” https://visi t-dav.github.io/visit-website/index.html. [accessed on 09/05/2024]. 

- [21] H. Childs, E. Brugger, B. Whitlock, J. Meredith, S. Ahern, K. Bonnell, M. Miller, G. Weber, C. Harrison, D. Pugmire, T. Fogal, C. Garth, A. Sanderson, E. W. Bethel, M. Durant, D. Camp, J. Favre, O. R¨ubel, P. Navratil, and F. Vivodtzev, “VisIt: An End-User Tool for Visualizing and Analyzing Very Large Data,” _Proceed SciDAC_ , pp. 1–16, 2011. 

- [22] “Tecplot Visualization and Analysis Tools for CFD Post-processing.” https://tecplot.com/. [accessed on 09/05/2024]. 

- [23] “VAPOR: Visualization and Analysis Platform for Ocean, Atmosphere, and Solar Researchers.” https: //www.vapor.ucar.edu/. [accessed on 09/05/2024]. 

- [24] R. Cheng, E. Murat, L.-F. Yu, S. Chen, and B. Han, “Understanding Online Education in Metaverse: Systems and User Experience Perspectives,” in _Proceedings of the 31st IEEE Conference on Virtual Reality and 3D User Interfaces_ , 2024. 

- [25] C. Walkington, J. Gravell, and W. Huang, “Using Virtual Reality During Remote Learning to Change the Way Teachers Think About Geometry, Collaboration, and Technology,” _Contemporary Issues in Technology and Teacher Education_ , vol. 21, no. 4, pp. 713–743, 2021. 

- [26] M. H. de Menendezand Carlos Escobar D´ıaz and R. Morales-Menendez, “Technologies for the future of learning: state of the art,” _International Journal on Interactive Design and Manufacturing_ , vol. 14, pp. 683– 695, 2020. 

- [27] S. Chowdhury and M. A. Schnabel, “Virtual environments as medium for laypeople to communicate and collaborate in urban design,” _Architectural Science Review_ , vol. 63, no. 5, 2020. 

- [28] R. Yu, N. Gu, G. Lee, and A. K. 1, “A Systematic Review of Architectural Design Collaboration in Immersive Virtual Environments,” _Designs_ , vol. 6, no. 5, 2022. 

- [29] R. Liu, C. Peng, Y. Zhang, H. Husarek, and Q. Yu, “A survey of immersive technologies and applications for industrial product development,” _Computers & Graphics_ , vol. 100, pp. 137–151, 2021. 

- [30] Q. Jia, Y. Guo, G. Wang, and S. J. Barnes, “Big Data Analytics in the Fight against Major Public Health Incidents (Including COVID-19): A Conceptual Framework,” _International Journal of Environmental Research and Public Health_ , vol. 17, no. 17, 2020. 

- [31] A. P. Adekugbe and C. V. Ibeh, “Harnessing Data Insights for Crisis Management in U.S. Public Health: Lessons Learned and Future Directions,” _International Medical Science Research Journal_ , vol. 4, no. 4, pp. 391–405, 2024. 

- [32] U. Ayachit, _The ParaView Guide: A Parallel Visualization Application_ . Clifton Park, NY, USA: Kitware, Inc., 2015. 

- [33] “ParaView - Open-source, multi-platform data analysis and visualization application.” https://www. paraview.org/. [accessed on 09/05/2024]. 

- [34] J. Ratcliffe, F. Soave, N. Bryan-Kinns, L. Tokarchuk, and I. Farkhatdinov, “Extended Reality (XR) Remote Research: a Survey of Drawbacks and Opportunities,” in _Proceedings of CHI Conference on Human Factors in Computing Systems_ , 2021. 

- [35] M. Vasarainen, S. Paavola, and L. Vetoshkina, “A Systematic Literature Review on Extended Reality: Virtual, Augmented and Mixed Reality in Working Life,” _International Journal of Virtual Reality_ , vol. 21, no. 2, pp. 1–28, 2021. 

- [36] M. Sereno, X. Wang, L. Besanc¸on, M. J. McGuffin, and T. Isenberg, “Collaborative Work in Augmented Reality: A Survey,” _IEEE Transactions on Visualization and Computer Graphics_ , vol. 28, no. 6, pp. 2530– 2549, 2022. 

- [37] C. Donalek, S. Djorgovski, S. Davidoff, A. Cioc, A. Wang, G. Longo, J. S. Norris, J. Zhang, E. Lawler, S. Yeh, A. Mahabal, M. Graham, and A. Drake, “Immersive and Collaborative Data Visualization Using Virtual Reality Platforms,” in _Proceedings of IEEE International Conference on Big Data_ , 2014. 

- [38] “ParaView XR Interface Plugin.” https://gitlab.kitware.com/paraview/paraview/-/blob/master/ Plugins/XRInterface/README.md. [accessed on 09/05/2024]. 

- [39] “ParaView CAVE Interaction Plugin.” https://gitlab.kitware.com/paraview/paraview/-/blob/mas ter/Plugins/CAVEInteraction/README.md. [accessed on 09/05/2024]. 

- [40] “Community Forum of ParaView.” https://discourse.paraview.org. [accessed on 09/05/2024]. 

- [41] “OpenXR.” https://www.khronos.org/openxr/. [accessed on 09/05/2024]. 

- [42] F. A. Nafis, A. Rose, S. Su, S. Chen, and B. Han, “Are We There Yet? Unravelling Usability Challenges and Opportunities in Collaborative Immersive Analytics for Domain Experts,” in _Proceedings of the 26th International Conference on Human-Computer Interaction_ , 2024. 

- [43] “WebXR Device API.” https://www.w3.org/TR/webxr/, 2020. [accessed on 09/05/2024]. 

- [44] A. Haas, A. Rossberg, D. L. Schuff, B. L. Titzer, M. Holman, D. Gohman, L. Wagner, A. Zakai, and J. Bastien, “Bringing the Web up to Speed with WebAssembly,” in _Proceedings of ACM SIGPLAN Conference on Programming Language Design and Implementation (PLDI)_ , 2017. 

- [45] A. Dakkak, C. Pearson, and W.-m. Hwu, “WebGPU: A Scalable Online Development Platform for GPU Programming Courses,” in _Proceedings of IEEE International Parallel and Distributed Processing Symposium Workshops (IPDPSW)_ , 2016. 

- [46] “ParaView GitLab.” https://gitlab.kitware.com/paraview/paraview. [accessed on 09/05/2024]. 

- [47] M. Cordeil, A. Cunningham, B. Bach, C. Hurter, B. H. Thomas, K. Marriott, and T. Dwyer, “IATK: An Immersive Analytics Toolkit,” in _Proceedings of IEEE Conference on Virtual Reality and 3D User Interfaces (VR)_ , 2019. 

- [48] “Vrui VR Toolkit.” https://web.cs.ucdavis.edu/%7Eokreylos/ResDev/Vrui/. [accessed on 09/05/2024]. 

- [49] A. Moran, V. Gadepally, M. Hubbell, and J. Kepner, “Improving Big Data visual analytics with interactive virtual reality,” in _Proceedings of IEEE High Performance Extreme Computing Conference (HPEC)_ , 2015. 

- [50] T. Mahmood, W. Fulmer, N. Mungoli, J. Huang, and A. Lu, “Improving Information Sharing and Collaborative Analysis for Remote GeoSpatial Visualization Using Mixed Reality,” in _Proceedings of IEEE International Symposium on Mixed and Augmented Reality (ISMAR)_ , 2019. 

- [51] M. Kraus, J. Fuchs, B. Sommer, K. Klein, U. Engelke, D. Keim, and F. Schreiber, “Immersive Analytics with Abstract 3D Visualizations: A Survey,” _Computer Graphics Forum_ , vol. 41, no. 1, pp. 201–229, 2022. 

- [52] “Agile software development.” https://en.wikipedia.org/wiki/Agile ~~s~~ oftware ~~d~~ evelopment. [accessed on 09/05/2024]. 

- [53] “DevOps.” https://en.wikipedia.org/wiki/DevOps. [accessed on 09/05/2024]. 

- [54] “ACM Workshop on Mobile Immersive Computing, Networking, and Systems (ImmerCom).” https: //immercom.github.io/. [accessed on 09/05/2024]. 

- [55] “Immersive Visualization Laboratories - Past, Present and Future (IVL).” https://sites.google.com /view/ivl-workshop. [accessed on 09/05/2024]. 

- [56] “ParaView Tutorials and Webinars.” https://www.paraview.org/tutorials/. [accessed on 09/05/2024]. 

- [57] K. Liu, N. Wu, and B. Han, “Demystifying Web-based Mobile Extended Reality Accelerated by WebAssembly,” in _Proceedings of the 23rd ACM Internet Measurement Conference (IMC)_ , 2023. 

- [58] R. Cheng, K. Liu, N. Wu, and B. Han, “Enriching Telepresence with Semantic-driven Holographic Communication,” in _Proceedings of ACM Workshop on Hot Topics in Networks (HotNets)_ , 2023. 

- [59] B. Han, S. Chen, J. Martin, P. Pathak, A. Varshney, H. Xue, L.-F. Yu, J. Zhang, and X. Zhao, “Immersive Computing: Vision, Infrastructure, and Use Cases,” in _Proceedings of IEEE International Conference on Collaboration and Internet Computing (CIC)_ , 2023. 

- [60] A. Kamari, N. Wu, H. K. Narsani, B. Han, and P. Pathak, “Environment-driven mmwave beamforming for multi-user immersive applications,” in _Proceedings of the 1st ACM Workshop on Mobile Immersive Computing, Networking, and Systems (ImmerCom 2023)_ , 2023. 

- [61] A. Zhang, C. Wang, Y. Hu, A. Hassan, Z. Zhang, B. Han, F. Qian, and S. Xu, “Habitus: Boosting Mobile Immersive Content Delivery through Full-body Pose Tracking and Multipath Networking,” in _Proceedings of USENIX Symposium on Networked Systems Design and Implementation (NSDI 2024)_ , 2024. 

- [62] N. Wu, K. Liu, R. Cheng, B. Han, and P. Zhou, “Theia: Gaze-driven and Perception-aware Volumetric Content Delivery for Mixed Reality Headsets,” in _Proceedings of the 22nd ACM International Conference on Mobile Systems, Applications, and Services (MobiSys 2024)_ , 2024. 

- [63] B. Chen, Z. Yan, B. Han, and K. Nahrstedt, “NeRFHub: A Context-Aware NeRF Serving Framework for Mobile Immersive Applications,” in _Proceedings of the 22nd ACM International Conference on Mobile Systems, Applications, and Services (MobiSys 2024)_ , 2024. 

- [64] Y. Liu, P. Zhou, Z. Zhang, A. Zhang, B. Han, Z. Li, and F. Qian, “MuV<sup>2</sup> : Scaling up Multi-user Mobile Volumetric Video Streaming via Content Hybridization and Sharing,” in _Proceedings of the 30th ACM Conference On Mobile Computing and Networking (MobiCom 2024)_ , 2024. 

