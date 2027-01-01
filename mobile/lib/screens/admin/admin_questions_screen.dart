import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/admin_repository.dart';
import '../../widgets/questions_inbox.dart';

/// Every shop's questions: the team answers, or hides one that should not be there.
class AdminQuestionsScreen extends StatelessWidget {
  const AdminQuestionsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final repo = context.read<AdminRepository>();
    return QuestionsInbox(load: repo.questions, answer: repo.answerQuestion, hide: repo.hideQuestion);
  }
}
